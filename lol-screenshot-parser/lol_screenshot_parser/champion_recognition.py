"""Geometry-independent, offline champion portrait and ban recognition."""

from __future__ import annotations

from dataclasses import dataclass
import cv2
import numpy as np

from .champion_assets import ChampionCatalog
from .models import BBox, ChampionCandidate, ChampionMatch


CANVAS_SIZE = 96
FEATURE_WEIGHTS = np.asarray([0.55, 0.30, 0.075, 0.075], dtype=np.float32)


def _normalized_plane(plane: np.ndarray, mask: np.ndarray) -> np.ndarray:
    values = plane.astype(np.float32)[mask]
    if values.size == 0:
        return np.zeros(0, dtype=np.float32)
    values = values - float(values.mean())
    norm = float(np.linalg.norm(values))
    return values / norm if norm > 1e-7 else np.zeros_like(values)


def extract_features(image: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """Return normalized Lab-lightness, gradient, and chroma vectors."""
    if image.size == 0:
        return np.zeros((4, int(mask.sum())), dtype=np.float32)
    resized = cv2.resize(image, (CANVAS_SIZE, CANVAS_SIZE), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(resized, cv2.COLOR_BGR2Lab)
    lightness, channel_a, channel_b = cv2.split(lab)
    gradient_x = cv2.Sobel(lightness, cv2.CV_32F, 1, 0, ksize=3)
    gradient_y = cv2.Sobel(lightness, cv2.CV_32F, 0, 1, ksize=3)
    gradient = cv2.magnitude(gradient_x, gradient_y)
    # A one-pixel erosion makes the gradient channel independent of colors
    # immediately outside the visible matching mask.  This keeps highlighted
    # HUD rings and ban frames from changing the structural feature vector.
    gradient_mask = cv2.erode(
        mask.astype(np.uint8), np.ones((3, 3), dtype=np.uint8), iterations=1
    ).astype(bool)
    stable_gradient = gradient.copy()
    stable_gradient[~gradient_mask] = 0
    return np.stack(
        [
            _normalized_plane(lightness, mask),
            _normalized_plane(stable_gradient, mask),
            _normalized_plane(channel_a, mask),
            _normalized_plane(channel_b, mask),
        ],
        axis=0,
    )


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


class ChampionRecognizer:
    """A reusable recognizer backed by one process-local catalog."""

    def __init__(self, catalog: ChampionCatalog):
        self.catalog = catalog
        self.player_thresholds = RecognitionThresholds(
            catalog.thresholds.player_score, catalog.thresholds.player_margin
        )
        self.ban_thresholds = RecognitionThresholds(
            catalog.thresholds.ban_score, catalog.thresholds.ban_margin
        )

    @staticmethod
    def _scores(query: np.ndarray, templates: np.ndarray) -> np.ndarray:
        if query.shape[1] != templates.shape[2]:
            raise ValueError("Query and template masks have different dimensions.")
        return np.einsum("vfd,fd,f->v", templates, query, FEATURE_WEIGHTS)

    def _aggregate(
        self,
        scores: np.ndarray,
        variant_indices: np.ndarray,
        variant_rows: np.ndarray | None = None,
    ) -> list[ChampionCandidate]:
        champion_count = self.catalog.champion_count
        best_scores = np.full(champion_count, -np.inf, dtype=np.float32)
        np.maximum.at(best_scores, variant_indices, scores)
        rows = variant_rows if variant_rows is not None else np.arange(len(scores))
        candidates: list[ChampionCandidate] = []
        for champion_index, score in enumerate(best_scores):
            variants = np.flatnonzero(variant_indices == champion_index)
            if variants.size:
                best_variant = int(rows[variants[np.argmax(scores[variants])]])
            else:
                best_variant = 0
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

    def _empty_ban(self, crop: np.ndarray) -> bool:
        if crop.size == 0:
            return True
        resized = cv2.resize(crop, (CANVAS_SIZE, CANVAS_SIZE), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        active = gray[self.catalog.ban_mask]
        return (
            float(active.mean()) < self.catalog.thresholds.empty_mean
            and float(active.std()) < self.catalog.thresholds.empty_std
        )

    def _rank(self, crop: np.ndarray, kind: str) -> list[ChampionCandidate]:
        mask = self.catalog.player_mask if kind == "player" else self.catalog.ban_mask
        if kind == "player":
            templates = self.catalog.round_features
            variant_indices = self.catalog.round_variant_indices
        else:
            templates = self.catalog.square_features
            variant_indices = self.catalog.square_variant_indices
        coarse_by_id: dict[str, ChampionCandidate] = {}
        transforms = []
        if kind == "player":
            transforms = [
                (scale, 0, dy) for scale in (0.94, 1.0, 1.06) for dy in (-3, -2, -1, 0, 1, 2, 3)
            ]
        else:
            transforms = [(1.0, dx, dy) for dx in (-2, 0, 2) for dy in (-2, 0, 2)]
        for scale, dx, dy in transforms:
            candidate_crop = cv2.warpAffine(
                crop,
                np.float32(
                    [
                        [scale, 0, dx + (1.0 - scale) * crop.shape[1] / 2.0],
                        [0, scale, dy + (1.0 - scale) * crop.shape[0] / 2.0],
                    ]
                ),
                (crop.shape[1], crop.shape[0]),
                flags=cv2.INTER_LINEAR,
                borderMode=cv2.BORDER_REFLECT101,
            )
            query = extract_features(candidate_crop, mask)
            for candidate in self._aggregate(self._scores(query, templates), variant_indices):
                previous = coarse_by_id.get(candidate.champion_id)
                if previous is None or candidate.score > previous.score:
                    coarse_by_id[candidate.champion_id] = candidate
        coarse = sorted(coarse_by_id.values(), key=lambda item: item.score, reverse=True)

        # Refine only the best eight canonical candidates with a tiny alignment search.
        candidate_ids = {candidate.champion_id for candidate in coarse[:8]}
        candidate_indices = {
            index
            for index, champion_id in enumerate(self.catalog.champion_ids)
            if champion_id in candidate_ids
        }
        refinement_rows = np.asarray(
            [
                index
                for index, champion_index in enumerate(variant_indices)
                if int(champion_index) in candidate_indices
            ],
            dtype=np.int32,
        )
        best_by_id = {candidate.champion_id: candidate for candidate in coarse}
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                shifted = cv2.warpAffine(
                    crop,
                    np.float32([[1, 0, dx], [0, 1, dy]]),
                    (crop.shape[1], crop.shape[0]),
                    flags=cv2.INTER_LINEAR,
                    borderMode=cv2.BORDER_REFLECT101,
                )
                shifted_query = extract_features(shifted, mask)
                scores = self._scores(shifted_query, templates[refinement_rows])
                refined = self._aggregate(
                    scores,
                    variant_indices[refinement_rows],
                    variant_rows=refinement_rows,
                )
                for candidate in refined:
                    if candidate.champion_id not in candidate_ids:
                        continue
                    previous = best_by_id[candidate.champion_id]
                    if candidate.score > previous.score:
                        best_by_id[candidate.champion_id] = candidate
        return sorted(best_by_id.values(), key=lambda item: item.score, reverse=True)

    def recognize(self, image: np.ndarray, bbox: BBox, *, kind: str) -> ChampionMatch:
        raw_crop = normalize_player_crop(image, bbox) if kind == "player" else image[
            max(0, bbox[0]) : max(0, bbox[2]), max(0, bbox[1]) : max(0, bbox[3])
        ]
        crop_variants = (
            [
                normalize_ban_crop(image, bbox, margin_fraction=margin)
                for margin in (0.08, 0.11, 0.14)
            ]
            if kind == "ban"
            else [raw_crop]
        )
        crop = crop_variants[1] if kind == "ban" else raw_crop
        if kind == "ban" and self._empty_ban(crop):
            return ChampionMatch(None, "empty", 0.0, 0.0, None, tuple(), bbox)
        candidates_by_id: dict[str, ChampionCandidate] = {}
        for candidate_crop in crop_variants:
            for candidate in self._rank(candidate_crop, kind):
                previous = candidates_by_id.get(candidate.champion_id)
                if previous is None or candidate.score > previous.score:
                    candidates_by_id[candidate.champion_id] = candidate
        candidates = sorted(candidates_by_id.values(), key=lambda item: item.score, reverse=True)
        top = candidates[0] if candidates else None
        second = candidates[1] if len(candidates) > 1 else None
        score = top.score if top else -1.0
        margin = score - (second.score if second else -1.0)
        thresholds = self.player_thresholds if kind == "player" else self.ban_thresholds
        accepted = top is not None and score >= thresholds.score and margin >= thresholds.margin
        return ChampionMatch(
            champion=top.display_name if accepted and top else None,
            status="accepted" if accepted else "review",
            score=float(score),
            margin=float(margin),
            second_candidate=second.display_name if second else None,
            candidates=tuple(candidates[:5]),
            bbox=bbox,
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
        "candidates": [
            {
                "champion_id": candidate.champion_id,
                "display_name": candidate.display_name,
                "variant_id": candidate.variant_id,
                "score": candidate.score,
            }
            for candidate in match.candidates
        ],
    }
