"""Offline, versioned champion artwork catalog used by visual recognition."""

from __future__ import annotations

import hashlib
import io
import json
from dataclasses import dataclass
from functools import lru_cache
from importlib import resources
from typing import Any

import cv2
import numpy as np


DEFAULT_CATALOG_VERSION = "15.22.1"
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

    @property
    def champion_count(self) -> int:
        return len(self.champion_ids)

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


def _verify_assets(root, manifest: dict[str, Any]) -> None:
    for asset in manifest.get("assets", []):
        path = str(asset["path"])
        raw = root.joinpath(path).read_bytes()
        actual = _sha256(raw)
        if actual != asset.get("sha256"):
            raise RuntimeError(f"Champion catalog checksum mismatch for {path}.")


def _load_mask(root, name: str, fallback: np.ndarray) -> np.ndarray:
    try:
        mask = _decode_image(root, name)
        if mask.ndim == 3:
            mask = cv2.cvtColor(mask, cv2.COLOR_BGR2GRAY)
        return mask > 0
    except FileNotFoundError:
        return fallback


@lru_cache(maxsize=2)
def load_catalog(version: str | None = None) -> ChampionCatalog:
    """Load and validate one local catalog; parsing never performs network I/O."""
    selected = version or DEFAULT_CATALOG_VERSION
    root = _resource_root(selected)
    manifest = _read_json(root, "manifest.json")
    if manifest.get("catalog_version") != selected:
        raise RuntimeError("Champion catalog version does not match its directory.")
    _verify_assets(root, manifest)

    feature_bytes = root.joinpath("features.npz").read_bytes()
    expected_features_sha = manifest.get("features_sha256")
    if expected_features_sha and _sha256(feature_bytes) != expected_features_sha:
        raise RuntimeError("Champion catalog feature checksum mismatch.")
    with np.load(io.BytesIO(feature_bytes), allow_pickle=False) as archive:
        round_features = np.asarray(archive["round_features"], dtype=np.float32)
        square_features = np.asarray(archive["square_features"], dtype=np.float32)
        round_variant_indices = np.asarray(archive["round_variant_indices"], dtype=np.int32)
        square_variant_indices = np.asarray(archive["square_variant_indices"], dtype=np.int32)

    size = int(manifest.get("preprocessing", {}).get("size", 96))
    player_fallback = np.zeros((size, size), dtype=bool)
    yy, xx = np.mgrid[:size, :size]
    center = (size - 1) / 2.0
    player_fallback = ((xx - center) ** 2 + (yy - center) ** 2) <= (size * 0.36) ** 2
    ban_fallback = np.ones((size, size), dtype=bool)
    player_mask = _load_mask(root, "player_matching_mask.png", player_fallback)
    ban_mask = _load_mask(root, "postgame_ban_visibility_mask.png", ban_fallback)

    champion_entries = manifest.get("champions", [])
    variants = tuple(
        ChampionVariant(
            variant_id=str(entry["variant_id"]),
            champion_id=str(entry["champion_id"]),
            display_name=str(entry["display_name"]),
            round_path=str(entry["round_path"]),
            square_path=str(entry["square_path"]),
            round_index=int(entry["round_index"]),
            square_index=int(entry["square_index"]),
        )
        for entry in champion_entries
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
        champion_ids=tuple(str(item["champion_id"]) for item in champion_entries),
        display_names=tuple(str(item["display_name"]) for item in champion_entries),
        round_features=round_features,
        square_features=square_features,
        round_variant_indices=round_variant_indices,
        square_variant_indices=square_variant_indices,
        player_mask=player_mask,
        ban_mask=ban_mask,
        thresholds=thresholds,
    )


def clear_catalog_cache() -> None:
    load_catalog.cache_clear()
