"""Offline, versioned champion artwork catalog used by visual recognition."""

from __future__ import annotations

import hashlib
import io
import json
from dataclasses import dataclass, field
from functools import lru_cache
from importlib import resources
from typing import Any

import cv2
import numpy as np


DEFAULT_CATALOG_VERSION = "16.15.1"
_ALIASES = {
    "monkeyking": "wukong",
    "armordillo": "rammus",
    "jester": "shaco",
    "cardmaster": "twistedfate",
    "steamgolem": "blitzcrank",
    "cryophoenix": "anivia",
    "greenterror": "chogath",
    "oriana": "orianna",
    "xinzhaorework": "xinzhao",
}


def normalize_champion_key(value: str) -> str:
    """Normalize user/config/catalog names without changing display spelling."""
    key = "".join(character for character in value.casefold() if character.isalnum())
    return _ALIASES.get(key, key)


@dataclass(frozen=True)
class ChampionVariant:
    variant_id: str
    champion_id: str
    display_name: str
    round_path: str
    square_path: str
    round_index: int
    square_index: int
    round_source: str | None = None
    square_source: str | None = None
    provenance: str = "pinned"


@dataclass(frozen=True)
class CatalogThresholds:
    player_score: float
    player_margin: float
    ban_score: float
    ban_margin: float
    empty_mean: float
    empty_std: float


@dataclass(frozen=True)
class ChampionCatalog:
    version: str
    source: dict[str, Any]
    variants: tuple[ChampionVariant, ...]
    champion_ids: tuple[str, ...]
    display_names: tuple[str, ...]
    round_features: np.ndarray
    square_features: np.ndarray
    round_variant_indices: np.ndarray
    square_variant_indices: np.ndarray
    player_mask: np.ndarray
    ban_mask: np.ndarray
    thresholds: CatalogThresholds
    roster_hash: str = ""
    profile_id: str = ""
    profile_hash: str = ""
    calibration_id: str = ""
    canonical_to_variant_indices: dict[str, tuple[int, ...]] = field(default_factory=dict)

    @property
    def champion_count(self) -> int:
        return len(self.champion_ids)

    @property
    def catalog_id(self) -> str:
        return f"{self.version}:{self.roster_hash or 'unhashed'}"

    def display_name_for(self, value: str) -> str | None:
        normalized = normalize_champion_key(value)
        for champion_id, display_name in zip(self.champion_ids, self.display_names):
            if normalize_champion_key(champion_id) == normalized:
                return display_name
        for display_name in self.display_names:
            if normalize_champion_key(display_name) == normalized:
                return display_name
        return None


def _resource_root(version: str):
    return resources.files("lol_screenshot_parser").joinpath(
        "assets", "champions", version
    )


def _read_json(root, name: str) -> dict[str, Any]:
    try:
        return json.loads(root.joinpath(name).read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise RuntimeError(f"Champion catalog is missing {name!r}.") from exc


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _decode_image(root, path: str) -> np.ndarray:
    raw = root.joinpath(path).read_bytes()
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise RuntimeError(f"Champion catalog image could not be decoded: {path}")
    return image


def _safe_asset_path(path: str) -> str:
    normalized = path.replace("\\", "/")
    if normalized.startswith("/") or ".." in normalized.split("/"):
        raise RuntimeError(f"Champion catalog asset path is not package-local: {path}")
    return normalized


def _verify_assets(root, manifest: dict[str, Any]) -> set[str]:
    if "asset_manifest" not in manifest and int(manifest.get("catalog_schema", 1)) >= 2:
        raise RuntimeError("Champion catalog schema 2 requires an asset manifest.")
    assets = manifest.get("asset_manifest", manifest.get("assets", []))
    if not assets:
        raise RuntimeError("Champion catalog has no asset checksums.")
    seen: set[str] = set()
    for asset in assets:
        path = _safe_asset_path(str(asset["path"]))
        seen.add(path)
        try:
            raw = root.joinpath(path).read_bytes()
        except FileNotFoundError as exc:
            raise RuntimeError(f"Champion catalog asset is missing: {path}") from exc
        actual = _sha256(raw)
        if actual != asset.get("sha256"):
            raise RuntimeError(f"Champion catalog checksum mismatch for {path}.")
    return seen


def _load_mask(root, name: str) -> np.ndarray:
    mask = _decode_image(root, name)
    if mask.ndim == 3:
        mask = cv2.cvtColor(mask, cv2.COLOR_BGR2GRAY)
    return mask > 0


def _canonical_entries(manifest: dict[str, Any]) -> list[dict[str, Any]]:
    entries = manifest.get("canonical_champions")
    if entries is not None:
        return list(entries)
    # Read the temporary baseline format while all packaged catalogs migrate.
    return [
        {"champion_id": entry["champion_id"], "display_name": entry["display_name"]}
        for entry in manifest.get("champions", [])
    ]


def _variant_entries(manifest: dict[str, Any]) -> list[dict[str, Any]]:
    entries = manifest.get("visual_variants")
    if entries is not None:
        return list(entries)
    return list(manifest.get("champions", []))


def _roster_hash(entries: list[dict[str, Any]]) -> str:
    canonical = "\n".join(
        f"{entry['champion_id']}\t{entry['display_name']}" for entry in entries
    ).encode("utf-8")
    return _sha256(canonical)


def _validate_features(
    name: str,
    features: np.ndarray,
    variant_indices: np.ndarray,
    variant_count: int,
    canonical_count: int,
    mask: np.ndarray,
    size: int,
) -> None:
    if features.ndim != 3 or features.shape[1:] != (4, int(mask.sum())):
        raise RuntimeError(
            f"{name} features have shape {features.shape}; expected "
            f"(variants, 4, {int(mask.sum())})."
        )
    if variant_indices.ndim != 1 or len(variant_indices) != len(features):
        raise RuntimeError(f"{name} variant index array does not match its features.")
    if len(variant_indices) != variant_count:
        raise RuntimeError(
            f"{name} feature count {len(variant_indices)} does not match "
            f"the {variant_count} visual variants."
        )
    if np.any(variant_indices < 0) or np.any(variant_indices >= canonical_count):
        raise RuntimeError(f"{name} variant indices contain an invalid row.")
    if not np.isfinite(features).all():
        raise RuntimeError(f"{name} feature array contains non-finite values.")
    if mask.shape != (size, size) or not mask.any():
        raise RuntimeError(f"{name} matching mask has the wrong shape or is empty.")


@lru_cache(maxsize=2)
def load_catalog(version: str | None = None) -> ChampionCatalog:
    """Load and validate one local catalog; parsing never performs network I/O."""
    selected = version or DEFAULT_CATALOG_VERSION
    root = _resource_root(selected)
    manifest = _read_json(root, "manifest.json")
    if manifest.get("catalog_version") != selected:
        raise RuntimeError("Champion catalog version does not match its directory.")
    asset_paths = _verify_assets(root, manifest)

    feature_bytes = root.joinpath("features.npz").read_bytes()
    expected_features_sha = manifest.get("features_sha256")
    if expected_features_sha and _sha256(feature_bytes) != expected_features_sha:
        raise RuntimeError("Champion catalog feature checksum mismatch.")
    with np.load(io.BytesIO(feature_bytes), allow_pickle=False) as archive:
        round_features = np.asarray(archive["round_features"], dtype=np.float32)
        square_features = np.asarray(archive["square_features"], dtype=np.float32)
        round_variant_indices = np.asarray(archive["round_variant_indices"], dtype=np.int32)
        square_variant_indices = np.asarray(archive["square_variant_indices"], dtype=np.int32)

    preprocessing = manifest.get("preprocessing", {})
    size = int(preprocessing.get("size", 96))
    player_mask = _load_mask(root, "player_matching_mask.png")
    ban_mask = _load_mask(root, "postgame_ban_visibility_mask.png")

    canonical_entries = _canonical_entries(manifest)
    variant_entries = _variant_entries(manifest)
    if not canonical_entries:
        raise RuntimeError("Champion catalog has no canonical champions.")
    canonical_ids = tuple(str(entry["champion_id"]) for entry in canonical_entries)
    canonical_names = tuple(str(entry["display_name"]) for entry in canonical_entries)
    if len(set(canonical_ids)) != len(canonical_ids):
        raise RuntimeError("Champion catalog contains duplicate canonical champion IDs.")
    declared_count = manifest.get("canonical_count")
    if declared_count is not None and int(declared_count) != len(canonical_ids):
        raise RuntimeError("Champion catalog canonical count does not match its roster.")
    computed_roster_hash = _roster_hash(canonical_entries)
    declared_roster_hash = str(manifest.get("roster_hash", computed_roster_hash))
    if declared_roster_hash != computed_roster_hash:
        raise RuntimeError("Champion catalog roster hash does not match its canonical set.")

    canonical_index = {champion_id: index for index, champion_id in enumerate(canonical_ids)}
    variants = tuple(
        ChampionVariant(
            variant_id=str(entry["variant_id"]),
            champion_id=str(entry["champion_id"]),
            display_name=str(
                entry.get(
                    "display_name",
                    canonical_names[canonical_index[str(entry["champion_id"])]],
                )
            ),
            round_path=_safe_asset_path(str(entry["round_path"])),
            square_path=_safe_asset_path(str(entry["square_path"])),
            round_index=int(entry["round_index"]),
            square_index=int(entry["square_index"]),
            round_source=entry.get("round_source"),
            square_source=entry.get("square_source"),
            provenance=str(entry.get("provenance", "pinned")),
        )
        for entry in variant_entries
    )
    if len({variant.variant_id for variant in variants}) != len(variants):
        raise RuntimeError("Champion catalog contains duplicate visual variant IDs.")
    for variant in variants:
        if variant.champion_id not in canonical_index:
            raise RuntimeError(
                f"Visual variant {variant.variant_id} maps to an unknown champion."
            )
        if (
            variant.round_source == variant.square_source
            and not variant.provenance.startswith("reviewed-")
        ):
            raise RuntimeError(
                f"Variant {variant.variant_id} has an unreviewed square round fallback."
            )
        if not (0 <= variant.round_index < len(round_features)) or not (
            0 <= variant.square_index < len(square_features)
        ):
            raise RuntimeError(f"Variant {variant.variant_id} has an invalid feature row.")
        if variant.round_path not in asset_paths or variant.square_path not in asset_paths:
            raise RuntimeError(f"Variant {variant.variant_id} is missing an asset checksum.")
        champion_index = canonical_index[variant.champion_id]
        if int(round_variant_indices[variant.round_index]) != champion_index:
            raise RuntimeError(f"Variant {variant.variant_id} has a mismatched round feature row.")
        if int(square_variant_indices[variant.square_index]) != champion_index:
            raise RuntimeError(f"Variant {variant.variant_id} has a mismatched square feature row.")
        # Decode every referenced file even when features are already cached;
        # this catches a corrupt or accidentally deleted packaged asset.
        _decode_image(root, variant.round_path)
        _decode_image(root, variant.square_path)
    if not variants:
        raise RuntimeError("Champion catalog has no visual variants.")

    _validate_features(
        "round",
        round_features,
        round_variant_indices,
        len(variants),
        len(canonical_ids),
        player_mask,
        size,
    )
    expected_indices = set(range(len(canonical_ids)))
    for name, indices in (
        ("round", round_variant_indices),
        ("square", square_variant_indices),
    ):
        if set(int(value) for value in np.unique(indices)) != expected_indices:
            raise RuntimeError(f"{name} features do not cover every canonical champion.")
    _validate_features(
        "square",
        square_features,
        square_variant_indices,
        len(variants),
        len(canonical_ids),
        ban_mask,
        size,
    )
    thresholds_payload = manifest.get("thresholds", {})
    thresholds = CatalogThresholds(
        player_score=float(thresholds_payload.get("player_score", 0.42)),
        player_margin=float(thresholds_payload.get("player_margin", 0.035)),
        ban_score=float(thresholds_payload.get("ban_score", 0.38)),
        ban_margin=float(thresholds_payload.get("ban_margin", 0.020)),
        empty_mean=float(thresholds_payload.get("empty_mean", 42.0)),
        empty_std=float(thresholds_payload.get("empty_std", 17.0)),
    )
    return ChampionCatalog(
        version=selected,
        source=dict(manifest.get("source", {})),
        variants=variants,
        champion_ids=canonical_ids,
        display_names=canonical_names,
        round_features=round_features,
        square_features=square_features,
        round_variant_indices=round_variant_indices,
        square_variant_indices=square_variant_indices,
        player_mask=player_mask,
        ban_mask=ban_mask,
        thresholds=thresholds,
        roster_hash=declared_roster_hash,
        profile_id=str(manifest.get("profile_id", preprocessing.get("profile_id", ""))),
        profile_hash=str(manifest.get("profile_hash", "")),
        calibration_id=str(manifest.get("calibration_id", "")),
        canonical_to_variant_indices={
            champion_id: tuple(
                index for index, variant in enumerate(variants)
                if variant.champion_id == champion_id
            )
            for champion_id in canonical_ids
        },
    )


def clear_catalog_cache() -> None:
    load_catalog.cache_clear()
