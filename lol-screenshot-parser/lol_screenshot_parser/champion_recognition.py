"""Offline champion recognition with geometry-family consensus.

The recognizer is intentionally independent of OCR, roster data, and fixture
truth.  A crop may use a small alignment search internally, but only one score
vector is emitted for each independent geometry family.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

import cv2
import numpy as np

from .champion_assets import ChampionCatalog
from .champion_profiles import PRODUCTION_PROFILE
from .models import (
    BBox,
    BanSlotRegion,
    ChampionCandidate,
    ChampionMatch,
    PlayerPortraitRegion,
    RecognitionView,
)


CANVAS_SIZE = 96
FEATURE_WEIGHTS = np.asarray(PRODUCTION_PROFILE.weights, dtype=np.float32)
_FAMILY_NAMES = {"local", "shared", "fallback", "panel", "grid"}


def _resize_interpolation(height: int, width: int) -> tuple[int, str]:
    if height > CANVAS_SIZE or width > CANVAS_SIZE:
        return cv2.INTER_AREA, "INTER_AREA"
    return cv2.INTER_CUBIC, "INTER_CUBIC"


def _normalized_plane(plane: np.ndarray, mask: np.ndarray) -> np.ndarray:
    values = plane.astype(np.float32)[mask]
    if values.size == 0:
        return np.zeros(0, dtype=np.float32)
    values = values - float(values.mean())
    norm = float(np.linalg.norm(values))
    return values / norm if norm > 1e-7 else np.zeros_like(values)


def extract_features(
    image: np.ndarray,
    mask: np.ndarray,
    *,
    valid_mask: np.ndarray | None = None,
    interpolation: int | None = None,
) -> np.ndarray:
    """Return fixed-shape normalized Lab/lightness/gradient/chroma features.

    ``valid_mask`` is source support from a direct original-image sample.  It
    is scattered back into the catalog mask's fixed coordinate space so
    synthetic border pixels are zero evidence, not a new visual signal.
    """

    target_mask = np.asarray(mask, dtype=bool)
    if image.size == 0:
        return np.zeros((4, int(target_mask.sum())), dtype=np.float32)
    resize_flag, _ = _resize_interpolation(image.shape[0], image.shape[1])
    resized = cv2.resize(
        image,
        (CANVAS_SIZE, CANVAS_SIZE),
        interpolation=interpolation if interpolation is not None else resize_flag,
    )
    if target_mask.shape != (CANVAS_SIZE, CANVAS_SIZE):
        target_mask = cv2.resize(
            target_mask.astype(np.uint8),
            (CANVAS_SIZE, CANVAS_SIZE),
            interpolation=cv2.INTER_NEAREST,
        ).astype(bool)
    support = np.ones((CANVAS_SIZE, CANVAS_SIZE), dtype=bool)
    if valid_mask is not None:
        support = cv2.resize(
            np.asarray(valid_mask, dtype=np.uint8),
            (CANVAS_SIZE, CANVAS_SIZE),
            interpolation=cv2.INTER_NEAREST,
        ).astype(bool)
    effective = target_mask & support

    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2Lab)
    lightness, channel_a, channel_b = cv2.split(lab)
    gradient_x = cv2.Sobel(lightness, cv2.CV_32F, 1, 0, ksize=3)
    gradient_y = cv2.Sobel(lightness, cv2.CV_32F, 0, 1, ksize=3)
    gradient = cv2.magnitude(gradient_x, gradient_y)
    gradient_mask = cv2.erode(
        effective.astype(np.uint8), np.ones((3, 3), dtype=np.uint8), iterations=1
    ).astype(bool)
    stable_gradient = gradient.copy()
    stable_gradient[~gradient_mask] = 0

    base_positions = np.flatnonzero(target_mask)

    def compact(plane: np.ndarray, plane_mask: np.ndarray) -> np.ndarray:
        values = _normalized_plane(plane, plane_mask)
        out = np.zeros(len(base_positions), dtype=np.float32)
        if values.size:
            target_positions = np.flatnonzero(plane_mask)
            base_lookup = np.searchsorted(base_positions, target_positions)
            out[base_lookup] = values
        return out

    return np.stack(
        [
            compact(lightness, effective),
            compact(stable_gradient, effective),
            compact(channel_a, effective),
            compact(channel_b, effective),
        ],
        axis=0,
    ).astype(np.float32)


def normalize_player_crop(image: np.ndarray, bbox: BBox) -> np.ndarray:
    top, left, bottom, right = bbox
    return image[max(0, top) : max(0, bottom), max(0, left) : max(0, right)]


def normalize_ban_crop(
    image: np.ndarray, bbox: BBox, *, margin_fraction: float = 0.11
) -> np.ndarray:
    top, left, bottom, right = bbox
    crop = image[max(0, top) : max(0, bottom), max(0, left) : max(0, right)]
    if crop.size == 0:
        return crop
    margin = max(1, int(round(min(crop.shape[:2]) * margin_fraction)))
    if crop.shape[0] > margin * 2 and crop.shape[1] > margin * 2:
        return crop[margin:-margin, margin:-margin]
    return crop


@dataclass(frozen=True)
class RecognitionThresholds:
    score: float
    margin: float


@dataclass
class _RankedView:
    view: RecognitionView
    candidates: list[ChampionCandidate]
    score_vector: np.ndarray
    top_variant_rows: np.ndarray


def _bbox_center(bbox: BBox) -> tuple[float, float]:
    top, left, bottom, right = bbox
    return ((left + right - 1) / 2.0, (top + bottom - 1) / 2.0)


def _sample_view(
    image: np.ndarray,
    *,
    center_x: float,
    center_y: float,
    native_diameter: float,
    family: str,
    quality: float,
    bbox: BBox,
) -> RecognitionView:
    diameter = max(12.0, float(native_diameter))
    patch = max(16, int(round(diameter * 1.20)))
    # getRectSubPix samples the original scoreboard directly.  Its implicit
    # border behavior is paired with an explicit source-support mask below.
    crop = cv2.getRectSubPix(
        image,
        (patch, patch),
        (float(center_x), float(center_y)),
    )
    yy = float(center_y) + np.arange(patch, dtype=np.float32) - (patch - 1) / 2.0
    xx = float(center_x) + np.arange(patch, dtype=np.float32) - (patch - 1) / 2.0
    valid = (
        (yy[:, None] >= 0)
        & (yy[:, None] < image.shape[0])
        & (xx[None, :] >= 0)
        & (xx[None, :] < image.shape[1])
    )
    interpolation, interpolation_name = _resize_interpolation(patch, patch)
    del interpolation
    return RecognitionView(
        crop=crop,
        valid_mask=valid,
        geometry_family=family if family in _FAMILY_NAMES else "fallback",
        geometry_quality=float(max(0.0, min(1.0, quality))),
        native_diameter=diameter,
        interpolation=interpolation_name,
        bbox=bbox,
    )


class ChampionRecognizer:
    """A reusable recognizer backed by one process-local catalog."""

    def __init__(self, catalog: ChampionCatalog):
        self.catalog = catalog
        self.profile_id = catalog.profile_id or "lab-gradient-chroma-v1"
        self.profile_hash = catalog.profile_hash
        self.player_thresholds = RecognitionThresholds(
            catalog.thresholds.player_score, catalog.thresholds.player_margin
        )
        self.ban_thresholds = RecognitionThresholds(
            catalog.thresholds.ban_score, catalog.thresholds.ban_margin
        )

    @staticmethod
    def _scores(query: np.ndarray, templates: np.ndarray) -> np.ndarray:
        if query.ndim != 2 or templates.ndim != 3 or query.shape[0] != templates.shape[1]:
            raise ValueError("Query and template feature dimensions do not match.")
        if query.shape[1] != templates.shape[2]:
            raise ValueError("Query and template masks have different dimensions.")
        return np.einsum("vfd,fd,f->v", templates, query, FEATURE_WEIGHTS)

    def _aggregate(
        self,
        scores: np.ndarray,
        variant_indices: np.ndarray,
        variant_rows: np.ndarray | None = None,
    ) -> list[ChampionCandidate]:
        best_scores = np.full(self.catalog.champion_count, -np.inf, dtype=np.float32)
        np.maximum.at(best_scores, variant_indices, scores)
        rows = variant_rows if variant_rows is not None else np.arange(len(scores))
        candidates: list[ChampionCandidate] = []
        for champion_index, score in enumerate(best_scores):
            variants = np.flatnonzero(variant_indices == champion_index)
            if variants.size:
                best_variant = int(rows[variants[np.argmax(scores[variants])]])
                variant = self.catalog.variants[best_variant]
            else:
                best_variant = self.catalog.canonical_to_variant_indices.get(
                    self.catalog.champion_ids[champion_index], (0,)
                )[0]
                variant = self.catalog.variants[best_variant]
            candidates.append(
                ChampionCandidate(
                    champion_id=self.catalog.champion_ids[champion_index],
                    display_name=self.catalog.display_names[champion_index],
                    variant_id=variant.variant_id,
                    score=float(score),
                )
            )
        return sorted(candidates, key=lambda item: item.score, reverse=True)

    def _aggregate_scores(
        self, scores: np.ndarray, variant_indices: np.ndarray
    ) -> tuple[np.ndarray, np.ndarray]:
        best_scores = np.full(self.catalog.champion_count, -np.inf, dtype=np.float32)
        best_rows = np.full(self.catalog.champion_count, -1, dtype=np.int32)
        for row, champion_index in enumerate(variant_indices):
            champion_index = int(champion_index)
            if scores[row] > best_scores[champion_index]:
                best_scores[champion_index] = scores[row]
                best_rows[champion_index] = row
        return best_scores, best_rows

    @staticmethod
    def _warp(crop: np.ndarray, valid: np.ndarray, scale: float, dx: float, dy: float):
        center_x = (crop.shape[1] - 1) / 2.0
        center_y = (crop.shape[0] - 1) / 2.0
        matrix = np.float32(
            [
                [scale, 0, dx + (1.0 - scale) * center_x],
                [0, scale, dy + (1.0 - scale) * center_y],
            ]
        )
        transformed = cv2.warpAffine(
            crop,
            matrix,
            (crop.shape[1], crop.shape[0]),
            flags=cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=0,
        )
        transformed_valid = cv2.warpAffine(
            valid.astype(np.uint8),
            matrix,
            (crop.shape[1], crop.shape[0]),
            flags=cv2.INTER_NEAREST,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=0,
        ).astype(bool)
        return transformed, transformed_valid

    def _rank_view(self, view: RecognitionView, kind: str) -> _RankedView:
        mask = self.catalog.player_mask if kind == "player" else self.catalog.ban_mask
        templates = self.catalog.round_features if kind == "player" else self.catalog.square_features
        variant_indices = (
            self.catalog.round_variant_indices
            if kind == "player"
            else self.catalog.square_variant_indices
        )
        if kind == "player":
            transforms = [
                (scale, dx, dy)
                for scale in (0.96, 1.0, 1.04)
                for dx in (-1.5, 0.0, 1.5)
                for dy in (-1.5, 0.0, 1.5)
            ]
        else:
            transforms = [(1.0, dx, dy) for dx in (-1.5, 0.0, 1.5) for dy in (-1.5, 0.0, 1.5)]

        best_scores = np.full(self.catalog.champion_count, -np.inf, dtype=np.float32)
        best_rows = np.full(self.catalog.champion_count, -1, dtype=np.int32)
        best_poses: list[tuple[float, float, float]] = [transforms[0]] * self.catalog.champion_count

        for pose in transforms:
            transformed, transformed_valid = self._warp(view.crop, view.valid_mask, *pose)
            query = extract_features(
                transformed,
                mask,
                valid_mask=transformed_valid,
                interpolation=(cv2.INTER_AREA if view.interpolation == "INTER_AREA" else cv2.INTER_CUBIC),
            )
            scores = self._scores(query, templates)
            pose_scores, pose_rows = self._aggregate_scores(scores, variant_indices)
            improved = pose_scores > best_scores
            best_scores[improved] = pose_scores[improved]
            best_rows[improved] = pose_rows[improved]
            for champion_index in np.flatnonzero(improved):
                best_poses[int(champion_index)] = pose

        # Refine around each champion's winning coarse pose.  This is a local
        # refinement of evidence already found in the full-catalog search.
        top_indices = np.argsort(best_scores)[::-1][:8]
        for champion_index in top_indices:
            if best_rows[champion_index] < 0:
                continue
            scale, dx, dy = best_poses[int(champion_index)]
            poses = [
                (scale, dx + sx, dy + sy)
                for sx in (-0.75, 0.0, 0.75)
                for sy in (-0.75, 0.0, 0.75)
            ]
            rows = np.flatnonzero(variant_indices == int(champion_index))
            for pose in poses:
                transformed, transformed_valid = self._warp(view.crop, view.valid_mask, *pose)
                query = extract_features(
                    transformed,
                    mask,
                    valid_mask=transformed_valid,
                    interpolation=(cv2.INTER_AREA if view.interpolation == "INTER_AREA" else cv2.INTER_CUBIC),
                )
                scores = self._scores(query, templates[rows])
                row_index = int(np.argmax(scores))
                if float(scores[row_index]) > float(best_scores[champion_index]):
                    best_scores[champion_index] = scores[row_index]
                    best_rows[champion_index] = int(rows[row_index])

        candidates = []
        for champion_index, score in enumerate(best_scores):
            row = int(best_rows[champion_index])
            if row < 0:
                continue
            variant = self.catalog.variants[row]
            candidates.append(
                ChampionCandidate(
                    champion_id=self.catalog.champion_ids[champion_index],
                    display_name=self.catalog.display_names[champion_index],
                    variant_id=variant.variant_id,
                    score=float(score),
                )
            )
        candidates.sort(key=lambda item: item.score, reverse=True)
        return _RankedView(view, candidates, best_scores, best_rows)

    def _empty_ban(self, crop: np.ndarray, valid_mask: np.ndarray | None = None) -> bool:
        if crop.size == 0:
            return True
        interpolation, _ = _resize_interpolation(crop.shape[0], crop.shape[1])
        resized = cv2.resize(crop, (CANVAS_SIZE, CANVAS_SIZE), interpolation=interpolation)
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        active_mask = self.catalog.ban_mask.copy()
        if valid_mask is not None:
            active_mask &= cv2.resize(
                valid_mask.astype(np.uint8), (CANVAS_SIZE, CANVAS_SIZE), interpolation=cv2.INTER_NEAREST
            ).astype(bool)
        active = gray[active_mask]
        if active.size == 0:
            return True
        return (
            float(active.mean()) < self.catalog.thresholds.empty_mean
            and float(active.std()) < self.catalog.thresholds.empty_std
        )

    def _default_views(self, image: np.ndarray, bbox: BBox, kind: str) -> list[RecognitionView]:
        center_x, center_y = _bbox_center(bbox)
        diameter = float(max(12, min(bbox[2] - bbox[0], bbox[3] - bbox[1]) / 1.20))
        families = ("panel", "grid", "fallback") if kind == "ban" else ("local", "shared", "fallback")
        return [
            _sample_view(
                image,
                center_x=center_x,
                center_y=center_y,
                native_diameter=diameter,
                family=family,
                quality=0.78 if family != "fallback" else 0.62,
                bbox=bbox,
            )
            for family in families
        ]

    def views_for_region(
        self, image: np.ndarray, region: PlayerPortraitRegion | BanSlotRegion
    ) -> list[RecognitionView]:
        if isinstance(region, PlayerPortraitRegion):
            radius = max(6.0, float(region.radius))
            local_x = region.local_center_x if region.local_center_x is not None else region.center_x
            local_y = region.local_center_y if region.local_center_y is not None else region.center_y
            shared_x = region.shared_center_x if region.shared_center_x is not None else region.center_x
            shared_y = region.shared_center_y if region.shared_center_y is not None else region.center_y
            shared_radius = region.shared_radius if region.shared_radius is not None else radius
            quality = max(0.05, min(1.0, float(region.geometry_quality)))
            return [
                _sample_view(image, center_x=local_x, center_y=local_y, native_diameter=2 * max(6.0, float(region.local_radius or radius)), family="local", quality=quality * 0.95, bbox=region.bbox),
                _sample_view(image, center_x=shared_x, center_y=shared_y, native_diameter=2 * max(6.0, float(shared_radius)), family="shared", quality=quality, bbox=region.bbox),
                _sample_view(image, center_x=region.center_x, center_y=region.center_y, native_diameter=2 * radius, family="fallback", quality=quality * 0.72, bbox=region.bbox),
            ]
        # Ban artwork is matched against the inner 78% of the HUD square.
        # Keep that crop as a direct original-image sample; using the full
        # square adds the frame and padding that the catalog never sees.
        inner_size = float(min(region.bbox[2] - region.bbox[0], region.bbox[3] - region.bbox[1])) * 0.79
        size = max(12.0, inner_size / 1.20)
        quality = max(0.05, min(1.0, float(region.geometry_quality or 0.7)))
        cx, cy = _bbox_center(region.bbox)
        grid_x = region.grid_center_x if region.grid_center_x is not None else cx
        grid_y = region.grid_center_y if region.grid_center_y is not None else cy
        normalized_x = (
            region.normalized_center_x
            if region.normalized_center_x is not None
            else cx
        )
        normalized_y = (
            region.normalized_center_y
            if region.normalized_center_y is not None
            else cy
        )
        return [
            _sample_view(image, center_x=cx, center_y=cy, native_diameter=size, family="panel", quality=quality, bbox=region.bbox),
            _sample_view(image, center_x=grid_x, center_y=grid_y, native_diameter=size, family="grid", quality=quality * 0.92, bbox=region.bbox),
            _sample_view(image, center_x=normalized_x, center_y=normalized_y, native_diameter=size, family="fallback", quality=quality * 0.72, bbox=region.bbox),
        ]

    @staticmethod
    def _normalise_scores(scores: np.ndarray) -> np.ndarray:
        finite = scores[np.isfinite(scores)]
        if finite.size == 0:
            return np.zeros_like(scores, dtype=np.float32)
        center = float(np.median(finite))
        scale = float(np.std(finite))
        if scale < 1e-6:
            scale = 1.0
        return ((scores - center) / scale).astype(np.float32)

    def recognize_region(
        self,
        image: np.ndarray,
        region: PlayerPortraitRegion | BanSlotRegion,
        *,
        kind: str,
    ) -> ChampionMatch:
        return self.recognize(
            image,
            region.bbox,
            kind=kind,
            views=self.views_for_region(image, region),
            geometry_quality={
                "source": region.source,
                "family": region.geometry_family,
                "quality": region.geometry_quality,
                "clipped": getattr(region, "clipped", False),
            },
        )

    def recognize(
        self,
        image: np.ndarray,
        bbox: BBox,
        *,
        kind: str,
        views: Sequence[RecognitionView] | None = None,
        geometry_quality: dict[str, Any] | None = None,
    ) -> ChampionMatch:
        if kind not in {"player", "ban"}:
            raise ValueError(f"Unknown champion recognition kind: {kind}")
        view_list = list(views) if views is not None else self._default_views(image, bbox, kind)
        if not view_list:
            return ChampionMatch(None, "review", -1.0, 0.0, None, tuple(), bbox, review_reason="no_views")

        if kind == "ban" and all(self._empty_ban(view.crop, view.valid_mask) for view in view_list):
            return ChampionMatch(
                None,
                "empty",
                0.0,
                0.0,
                None,
                tuple(),
                bbox,
                consensus_support=1.0,
                geometry_quality=geometry_quality or {},
                profile_id=self.profile_id,
                profile_hash=self.profile_hash,
                catalog_id=self.catalog.catalog_id,
                review_reason="empty_slot",
            )

        ranked = [self._rank_view(view, kind) for view in view_list]
        weights = np.asarray(
            [max(0.05, float(item.view.geometry_quality)) for item in ranked], dtype=np.float32
        )
        raw_scores = np.stack([item.score_vector for item in ranked])
        normalized_scores = np.stack([self._normalise_scores(row) for row in raw_scores])
        combined = np.average(normalized_scores, axis=0, weights=weights)
        raw_combined = np.average(raw_scores, axis=0, weights=weights)
        order = np.argsort(combined)[::-1]
        winner_index = int(order[0]) if len(order) else -1
        second_index = int(order[1]) if len(order) > 1 else -1
        score = float(raw_combined[winner_index]) if winner_index >= 0 else -1.0
        second_score = float(raw_combined[second_index]) if second_index >= 0 else -1.0
        margin = score - second_score

        family_winners = [
            item.candidates[0].champion_id if item.candidates else None for item in ranked
        ]
        total_weight = float(weights.sum()) or 1.0
        support = float(
            sum(weight for weight, champion_id in zip(weights, family_winners) if champion_id == self.catalog.champion_ids[winner_index])
            / total_weight
        ) if winner_index >= 0 else 0.0
        reliable = [
            item for item in ranked if item.view.geometry_quality >= 0.25
        ]
        low_resolution = float(np.median([item.view.native_diameter for item in ranked])) < 32.0
        agreement_count = sum(
            item.candidates and item.candidates[0].champion_id == self.catalog.champion_ids[winner_index]
            for item in reliable
        ) if winner_index >= 0 else 0
        required_agreement = len(reliable) if low_resolution else min(2, len(reliable))
        thresholds = self.player_thresholds if kind == "player" else self.ban_thresholds
        reason: str | None = None
        if len(reliable) < 2:
            reason = "insufficient_geometry_quality"
        elif agreement_count < required_agreement:
            reason = "view_disagreement"
        elif geometry_quality and geometry_quality.get("clipped"):
            reason = "clipped_crop"
        elif score < thresholds.score:
            reason = "score_gate"
        elif margin < thresholds.margin:
            reason = "margin_gate"

        candidates: list[ChampionCandidate] = []
        for champion_index in order[:5]:
            champion_index = int(champion_index)
            source_candidates = [
                candidate
                for item in ranked
                for candidate in item.candidates
                if candidate.champion_id == self.catalog.champion_ids[champion_index]
            ]
            if source_candidates:
                best = max(source_candidates, key=lambda candidate: candidate.score)
                candidates.append(
                    ChampionCandidate(
                        champion_id=self.catalog.champion_ids[champion_index],
                        display_name=self.catalog.display_names[champion_index],
                        variant_id=best.variant_id,
                        score=float(raw_combined[champion_index]),
                    )
                )
        top = candidates[0] if candidates else None
        second = candidates[1] if len(candidates) > 1 else None
        accepted = top is not None and reason is None
        view_evidence = tuple(
            {
                "geometry_family": item.view.geometry_family,
                "geometry_quality": float(item.view.geometry_quality),
                "native_diameter": float(item.view.native_diameter),
                "interpolation": item.view.interpolation,
                "bbox": list(item.view.bbox),
                "top_five": [
                    {
                        "champion_id": candidate.champion_id,
                        "display_name": candidate.display_name,
                        "variant_id": candidate.variant_id,
                        "score": float(candidate.score),
                    }
                    for candidate in item.candidates[:5]
                ],
                "score_vector": [float(value) for value in item.score_vector],
            }
            for item in ranked
        )
        return ChampionMatch(
            champion=top.display_name if accepted and top else None,
            status="accepted" if accepted else "review",
            score=score,
            margin=margin,
            second_candidate=second.display_name if second else None,
            candidates=tuple(candidates),
            bbox=bbox,
            consensus_support=support,
            geometry_quality=geometry_quality or {},
            profile_id=self.profile_id,
            profile_hash=self.profile_hash,
            catalog_id=self.catalog.catalog_id,
            view_evidence=view_evidence,
            review_reason=reason,
        )


def match_to_dict(match: ChampionMatch) -> dict:
    return {
        "champion": match.champion,
        "status": match.status,
        "score": match.score,
        "margin": match.margin,
        "second_candidate": match.second_candidate,
        "bbox": list(match.bbox),
        "source": match.source,
        "consensus_support": match.consensus_support,
        "geometry_quality": match.geometry_quality,
        "profile_id": match.profile_id,
        "profile_hash": match.profile_hash,
        "catalog_id": match.catalog_id,
        "review_reason": match.review_reason,
        "candidates": [
            {
                "champion_id": candidate.champion_id,
                "display_name": candidate.display_name,
                "variant_id": candidate.variant_id,
                "score": candidate.score,
            }
            for candidate in match.candidates
        ],
        "view_evidence": list(match.view_evidence),
    }
