"""Build the pinned offline champion catalog.

The parser never invokes this module or performs network requests. Maintainers
run it when refreshing a pinned CommunityDragon/Data Dragon snapshot.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import cv2
import numpy as np

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = PACKAGE_ROOT / "lol_screenshot_parser" / "assets" / "champions"
DEFAULT_VERSION = "16.15.1"
CDRAGON_ROOT = "https://raw.communitydragon.org/{patch}/game/assets/characters"
DDragon_ROOT = "https://ddragon.leagueoflegends.com/cdn/{patch}"

SPECIAL_ROUND_PATHS = {
    "anivia": "anivia/hud/cryophoenix_circle.png",
    "blitzcrank": "blitzcrank/hud/steamgolem_circle.png",
    "chogath": "chogath/hud/greenterror_circle.png",
    "leblanc": "leblanc/hud/leblanc_circle_0.leblanc_rework.png",
    "orianna": "orianna/hud/oriana_circle.png",
    "rammus": "rammus/hud/armordillo_circle.png",
    "shaco": "shaco/hud/jester_circle.png",
    "teemo": "teemo/hud/teemo_circle_0.asu_teemo.png",
    "viktor": "viktor/hud/viktor_circle_0.viktorvgu.png",
    "xinzhao": "xinzhao/hud/xinzhaorework_circle_0.xinzhaorework.png",
    "zilean": "zilean/hud/chronokeeper_circle.png",
}


def _get(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": "pickl-champion-catalog/1"})
    with urlopen(request, timeout=30) as response:  # noqa: S310 - pinned maintainer input
        return response.read()


def _try_get(urls: list[str]) -> tuple[str, bytes]:
    failures = []
    for url in urls:
        try:
            return url, _get(url)
        except (HTTPError, URLError, TimeoutError) as exc:
            failures.append(f"{url}: {exc}")
    raise RuntimeError("No champion asset URL succeeded:\n" + "\n".join(failures))


def _slug(key: str) -> str:
    return "".join(character for character in key.casefold() if character.isalnum())


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _roster_hash(entries: list[dict[str, str]]) -> str:
    payload = "\n".join(
        f"{entry['key']}\t{entry['name']}" for entry in entries
    ).encode("utf-8")
    return _sha256(payload)


def _write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def _image_bytes(data: bytes) -> np.ndarray:
    image = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise RuntimeError("Downloaded champion image could not be decoded.")
    return image


def _mask_files(root: Path) -> tuple[np.ndarray, np.ndarray]:
    size = 96
    yy, xx = np.mgrid[:size, :size]
    center = (size - 1) / 2.0
    player = (((xx - center) ** 2 + (yy - center) ** 2) <= (size * 0.36) ** 2).astype(
        np.uint8
    ) * 255
    ban = np.ones((size, size), dtype=np.uint8) * 255
    ban[:7, :] = 0
    ban[-7:, :] = 0
    ban[:, :7] = 0
    ban[:, -7:] = 0
    # The post-game ban overlay is a rising slash: bottom-left to top-right.
    ban[np.abs(xx + yy - (size - 1)) <= 7] = 0
    for name, image in (
        ("player_matching_mask.png", player),
        ("postgame_ban_visibility_mask.png", ban),
        ("empty_ban_template.png", np.zeros((size, size), dtype=np.uint8)),
    ):
        ok, encoded = cv2.imencode(".png", image)
        if not ok:
            raise RuntimeError(f"Could not encode catalog mask {name}.")
        _write_bytes(root / name, encoded.tobytes())
    return player > 0, ban > 0


def _catalog_payload(patch: str) -> list[dict[str, str]]:
    data = json.loads(_get(f"{DDragon_ROOT.format(patch=patch)}/data/en_US/champion.json"))
    return sorted(
        ({"key": str(key), "name": str(value["name"])} for key, value in data["data"].items()),
        key=lambda item: item["key"].casefold(),
    )


def build(patch: str, root: Path) -> None:
    cdragon_patch = patch.rsplit(".", 1)[0]
    entries = _catalog_payload(patch)
    version_root = root / patch
    manifest_champions = []
    source_assets = []
    round_images = []
    square_images = []
    player_mask, ban_mask = _mask_files(version_root)

    for item in entries:
        champion_id = _slug(item["key"])
        round_relative = SPECIAL_ROUND_PATHS.get(champion_id)
        round_urls = []
        if round_relative:
            round_urls.append(f"{CDRAGON_ROOT.format(patch=cdragon_patch)}/{round_relative}")
        round_urls.extend(
            [
                f"{CDRAGON_ROOT.format(patch=cdragon_patch)}/{champion_id}/hud/{champion_id}_circle.png",
                f"{CDRAGON_ROOT.format(patch=cdragon_patch)}/{champion_id}/hud/{champion_id}_circle_0.png",
            ]
        )
        square_url = f"{DDragon_ROOT.format(patch=patch)}/img/champion/{item['key']}.png"
        square_data = _get(square_url)
        round_url, round_data = _try_get(round_urls)
        round_path = f"round/{champion_id}.png"
        square_path = f"square/{champion_id}.png"
        _write_bytes(version_root / round_path, round_data)
        _write_bytes(version_root / square_path, square_data)
        round_images.append(_image_bytes(round_data))
        square_images.append(_image_bytes(square_data))
        round_index = len(round_images) - 1
        square_index = len(square_images) - 1
        manifest_champions.append(
            {
                "champion_id": champion_id,
                "display_name": item["name"],
                "variant_id": f"{champion_id}-base",
                "round_path": round_path,
                "square_path": square_path,
                "round_index": round_index,
                "square_index": square_index,
                "round_source": round_url,
                "square_source": square_url,
                "provenance": "communitydragon-hud",
            }
        )

    if str(PACKAGE_ROOT) not in sys.path:
        sys.path.insert(0, str(PACKAGE_ROOT))
    from lol_screenshot_parser.champion_recognition import extract_features
    from lol_screenshot_parser.champion_profiles import PRODUCTION_PROFILE

    round_features = np.stack([extract_features(image, player_mask) for image in round_images])
    square_features = np.stack([extract_features(image, ban_mask) for image in square_images])
    round_indices = np.arange(len(round_images), dtype=np.int32)
    square_indices = np.arange(len(square_images), dtype=np.int32)
    feature_path = version_root / "features.npz"
    np.savez_compressed(
        feature_path,
        round_features=round_features,
        square_features=square_features,
        round_variant_indices=round_indices,
        square_variant_indices=square_indices,
    )

    for entry in manifest_champions:
        for path_key in ("round_path", "square_path"):
            path = version_root / entry[path_key]
            source_assets.append({"path": entry[path_key], "sha256": _sha256(path.read_bytes())})
    for name in ("player_matching_mask.png", "postgame_ban_visibility_mask.png", "empty_ban_template.png"):
        path = version_root / name
        source_assets.append({"path": name, "sha256": _sha256(path.read_bytes())})

    canonical_champions = [
        {"champion_id": _slug(item["key"]), "display_name": item["name"]}
        for item in entries
    ]
    manifest = {
        "catalog_version": patch,
        "catalog_schema": 2,
        "canonical_count": len(canonical_champions),
        "roster_hash": _roster_hash(entries),
        "profile_id": "lab-gradient-chroma-v1",
        "profile_hash": PRODUCTION_PROFILE.identity_hash,
        "calibration_id": "global-thresholds-v1",
        "source": {
            "communitydragon_patch": cdragon_patch,
            "ddragon_patch": patch,
            "communitydragon_commit": cdragon_patch,
        },
        "preprocessing": {"size": 96, "feature_order": ["lab_l", "gradient", "lab_a", "lab_b"]},
        "thresholds": {
            "player_score": 0.46,
            "player_margin": 0.035,
            "ban_score": 0.38,
            "ban_margin": 0.020,
            "empty_mean": 42.0,
            "empty_std": 17.0,
        },
        "canonical_champions": canonical_champions,
        "visual_variants": manifest_champions,
        "asset_manifest": source_assets,
    }
    manifest["features_sha256"] = _sha256(feature_path.read_bytes())
    (version_root / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Built {len(manifest_champions)} champions at {version_root}")


def check(root: Path, patch: str) -> None:
    version_root = root / patch
    manifest_path = version_root / "manifest.json"
    if not manifest_path.exists():
        raise SystemExit(f"Catalog manifest not found: {manifest_path}")
    sys.path.insert(0, str(PACKAGE_ROOT))
    from lol_screenshot_parser.champion_assets import load_catalog

    catalog = load_catalog(patch)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected_count = int(manifest.get("canonical_count", 0))
    if expected_count <= 0 or catalog.champion_count != expected_count:
        raise SystemExit(
            f"Catalog roster mismatch: manifest={expected_count}, loaded={catalog.champion_count}."
        )
    if catalog.round_features.shape[0] != len(catalog.variants):
        raise SystemExit("Round feature count does not match visual variant count.")
    if catalog.square_features.shape[0] != len(catalog.variants):
        raise SystemExit("Square feature count does not match visual variant count.")
    print(f"Catalog OK: {patch}, {catalog.champion_count} champions")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--patch", default=DEFAULT_VERSION)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        if args.check:
            check(ASSET_ROOT, args.patch)
        else:
            build(args.patch, ASSET_ROOT)
    except (HTTPError, URLError, TimeoutError, RuntimeError, OSError) as exc:
        raise SystemExit(str(exc)) from exc


if __name__ == "__main__":
    main()
