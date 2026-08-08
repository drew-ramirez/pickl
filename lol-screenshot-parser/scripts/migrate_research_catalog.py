"""Create the checked-in research catalog from the pinned baseline and local references.

This is a maintainer-only migration helper.  The parser never imports it and
never reads the reference directory at runtime.  It exists so catalog changes
are reproducible without turning the runtime into a network client.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def slug(value: str) -> str:
    return "".join(character for character in value.casefold() if character.isalnum())


def image(path: Path) -> np.ndarray:
    decoded = cv2.imdecode(np.frombuffer(path.read_bytes(), dtype=np.uint8), cv2.IMREAD_COLOR)
    if decoded is None:
        raise RuntimeError(f"Could not decode catalog asset: {path}")
    return decoded


def write_copy(source: Path, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--target", type=Path, required=True)
    parser.add_argument("--reference-root", type=Path, required=True)
    args = parser.parse_args()

    baseline_manifest = json.loads(
        (args.baseline / "manifest.json").read_text(encoding="utf-8")
    )
    reference = json.loads(
        (args.reference_root / "champion.json").read_text(encoding="utf-8")
    )
    reference_champions = sorted(
        (
            {"champion_id": slug(value["id"]), "display_name": str(value["name"]), "key": key}
            for key, value in reference["data"].items()
            if not str(key).startswith("Jade_")
        ),
        key=lambda entry: entry["champion_id"],
    )
    if len(reference_champions) != 173:
        raise RuntimeError(f"Expected the research snapshot to contain 173 champions, got {len(reference_champions)}.")

    baseline_by_id = {
        str(entry["champion_id"]): entry for entry in baseline_manifest["champions"]
    }
    for champion in reference_champions:
        if champion["champion_id"] not in baseline_by_id and champion["champion_id"] not in {"locke", "zaahen"}:
            raise RuntimeError(f"No pinned baseline asset for {champion['champion_id']}.")

    sys.path.insert(0, str(args.target.parents[3]))
    from lol_screenshot_parser.champion_recognition import extract_features
    from lol_screenshot_parser.champion_profiles import PRODUCTION_PROFILE

    player_mask_path = args.target / "player_matching_mask.png"
    ban_mask_path = args.target / "postgame_ban_visibility_mask.png"
    player_mask = image(player_mask_path)[:, :, 0] > 0
    ban_mask = image(ban_mask_path)[:, :, 0] > 0

    variants: list[dict[str, object]] = []
    round_images: list[np.ndarray] = []
    square_images: list[np.ndarray] = []
    canonical_index = {
        champion["champion_id"]: index for index, champion in enumerate(reference_champions)
    }

    reference_squares = args.reference_root / "squares"
    for champion in reference_champions:
        champion_id = champion["champion_id"]
        if champion_id in baseline_by_id:
            base = dict(baseline_by_id[champion_id])
            round_path = args.target / str(base["round_path"])
            square_path = args.target / str(base["square_path"])
            round_source = base.get("round_source")
            provenance = "pinned-communitydragon"
            if round_source == base.get("square_source"):
                provenance = "reviewed-round-exception"
            variants.append(
                {
                    "variant_id": f"{champion_id}-base",
                    "champion_id": champion_id,
                    "display_name": champion["display_name"],
                    "round_path": str(round_path.relative_to(args.target)).replace("\\", "/"),
                    "square_path": str(square_path.relative_to(args.target)).replace("\\", "/"),
                    "round_source": round_source,
                    "square_source": base.get("square_source"),
                    "provenance": provenance,
                }
            )
            round_images.append(image(round_path))
            square_images.append(image(square_path))
        else:
            source = reference_squares / f"{champion['key']}.png"
            if not source.exists():
                raise RuntimeError(f"Reference square asset is missing: {source}")
            round_path = args.target / "round" / f"{champion_id}-reviewed.png"
            square_path = args.target / "square" / f"{champion_id}.png"
            write_copy(source, round_path)
            write_copy(source, square_path)
            variants.append(
                {
                    "variant_id": f"{champion_id}-reviewed-round",
                    "champion_id": champion_id,
                    "display_name": champion["display_name"],
                    "round_path": str(round_path.relative_to(args.target)).replace("\\", "/"),
                    "square_path": str(square_path.relative_to(args.target)).replace("\\", "/"),
                    "round_source": f"local-reference/{source.name}",
                    "square_source": f"local-reference/{source.name}",
                    "provenance": "reviewed-round-reference",
                }
            )
            round_images.append(image(round_path))
            square_images.append(image(square_path))

        if champion_id == "shyvana":
            source = reference_squares / "Shyvana.png"
            round_path = args.target / "round" / "shyvana-current-reviewed.png"
            square_path = args.target / "square" / "shyvana-current.png"
            write_copy(source, round_path)
            write_copy(source, square_path)
            variants.append(
                {
                    "variant_id": "shyvana-current",
                    "champion_id": "shyvana",
                    "display_name": champion["display_name"],
                    "round_path": str(round_path.relative_to(args.target)).replace("\\", "/"),
                    "square_path": str(square_path.relative_to(args.target)).replace("\\", "/"),
                    "round_source": "local-reference/Shyvana.png",
                    "square_source": "local-reference/Shyvana.png",
                    "provenance": "reviewed-historical-visual-variant",
                }
            )
            round_images.append(image(round_path))
            square_images.append(image(square_path))

    round_features = np.stack([extract_features(item, player_mask) for item in round_images])
    square_features = np.stack([extract_features(item, ban_mask) for item in square_images])
    for index, item in enumerate(variants):
        item["round_index"] = index
        item["square_index"] = index
    variant_indices = np.asarray(
        [canonical_index[str(item["champion_id"])] for item in variants], dtype=np.int32
    )
    feature_path = args.target / "features.npz"
    np.savez_compressed(
        feature_path,
        round_features=round_features,
        square_features=square_features,
        round_variant_indices=variant_indices,
        square_variant_indices=variant_indices,
    )

    asset_paths = {
        str(item[key])
        for item in variants
        for key in ("round_path", "square_path")
    }
    asset_paths.update(
        {"player_matching_mask.png", "postgame_ban_visibility_mask.png", "empty_ban_template.png"}
    )
    assets = [
        {"path": path, "sha256": sha256((args.target / path).read_bytes())}
        for path in sorted(asset_paths)
    ]
    canonical = [
        {"champion_id": item["champion_id"], "display_name": item["display_name"]}
        for item in reference_champions
    ]
    roster_hash = sha256(
        "\n".join(f"{item['champion_id']}\t{item['display_name']}" for item in canonical).encode()
    )
    manifest = {
        "catalog_version": "16.15.1",
        "catalog_schema": 2,
        "canonical_count": len(canonical),
        "roster_hash": roster_hash,
        "profile_id": "lab-gradient-chroma-v1",
        "profile_hash": PRODUCTION_PROFILE.identity_hash,
        "calibration_id": "global-thresholds-v1",
        "source": {
            "authoritative_roster": "local-reference/champion.json",
            "authoritative_version": reference.get("type", "champion") + ":16.15.1",
            "communitydragon_policy": "exact-round-hud-or-reviewed-exception",
        },
        "preprocessing": {
            "size": 96,
            "feature_order": ["lab_l", "gradient", "lab_a", "lab_b"],
            "mask_identity": "player-circle-v1/postgame-ban-v1",
        },
        "thresholds": baseline_manifest.get("thresholds", {}),
        "canonical_champions": canonical,
        "visual_variants": variants,
        "asset_manifest": assets,
        "features_sha256": sha256(feature_path.read_bytes()),
    }
    (args.target / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"Built research catalog: {len(canonical)} canonical champions, {len(variants)} visual variants")


if __name__ == "__main__":
    main()
