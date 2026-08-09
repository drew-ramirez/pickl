"""Evaluate current champion and ban recognition across an import manifest.

The command is intentionally observation-only: it reads source scoreboards and
legacy orientation configs, then writes a versioned recognition sidecar. It
never edits import payloads or writes to MongoDB.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from lol_screenshot_parser.ocr_utils import imread  # noqa: E402
from lol_screenshot_parser.parser import load_default_champion_recognizer  # noqa: E402
from lol_screenshot_parser.scoreboard import parse_scoreboard  # noqa: E402


SCHEMA_VERSION = 1
PARSER_FINGERPRINT_FILES = (
    "lol_screenshot_parser/champion_recognition.py",
    "lol_screenshot_parser/scoreboard.py",
    "lol_screenshot_parser/scoreboard_icons.py",
)


@dataclass(frozen=True)
class BatchItem:
    game_key: str
    source_folder: str
    scoreboard_path: str
    config_path: str
    expected_source_hash: str


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parser_fingerprint() -> str:
    digest = hashlib.sha256()
    for relative_path in PARSER_FINGERPRINT_FILES:
        path = REPO_ROOT / relative_path
        digest.update(relative_path.encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()


def _opposite_side(side: str) -> str:
    if side == "Blue Side":
        return "Red Side"
    if side == "Red Side":
        return "Blue Side"
    raise ValueError(f"Unsupported team1_side: {side!r}")


def _status_counts(matches: list[dict[str, Any]]) -> dict[str, int]:
    counts = {"accepted": 0, "review": 0, "empty": 0, "missing": 0}
    for match in matches:
        status = match.get("status")
        if status in counts:
            counts[status] += 1
        else:
            counts["missing"] += 1
    return counts


def _resolution_status(matches: list[dict[str, Any]], expected_count: int) -> str:
    if len(matches) != expected_count:
        return "review"
    return (
        "resolved"
        if all(match.get("status") in {"accepted", "empty"} for match in matches)
        else "review"
    )


def _load_config(path: Path) -> dict[str, Any]:
    config = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(config, dict):
        raise ValueError(f"Config must be an object: {path}")
    return config


def _evaluate_item(item: BatchItem, fingerprint: str) -> dict[str, Any]:
    started = time.perf_counter()
    scoreboard_path = Path(item.scoreboard_path)
    config_path = Path(item.config_path)
    source_hash = _sha256_file(scoreboard_path)
    if source_hash != item.expected_source_hash:
        raise ValueError(
            f"{item.game_key}: scoreboard hash changed; expected "
            f"{item.expected_source_hash}, got {source_hash}"
        )

    config = _load_config(config_path)
    team1_side = config.get("team1_side")
    if team1_side not in {"Blue Side", "Red Side"}:
        raise ValueError(f"{item.game_key}: config has no valid team1_side")

    image = imread(str(scoreboard_path))
    scoreboard = parse_scoreboard(
        image,
        team1_side,
        champion_recognizer=load_default_champion_recognizer(),
    )
    visual = scoreboard.get("visual_recognition", {})
    players = list(visual.get("player_matches", []))
    top_bans = list(visual.get("top_bans", []))
    bottom_bans = list(visual.get("bottom_bans", []))
    bans = [*top_bans, *bottom_bans]
    bottom_side = _opposite_side(team1_side)

    return {
        "schema_version": SCHEMA_VERSION,
        "result_kind": "parsegames_visual_recognition",
        "parser_fingerprint": fingerprint,
        "game_key": item.game_key,
        "source_folder": item.source_folder,
        "source_hash": source_hash,
        "scoreboard_path": str(scoreboard_path),
        "team1_side": team1_side,
        "physical_side_map": {"team1": team1_side, "team2": bottom_side},
        "catalog_version": visual.get("catalog_version"),
        "catalog_id": visual.get("catalog_id"),
        "profile_id": visual.get("profile_id"),
        "players": players,
        "bans_by_physical_team": {"team1": top_bans, "team2": bottom_bans},
        "summary": {
            "player_regions": len(visual.get("player_regions", [])),
            "ban_regions": len(visual.get("top_ban_regions", []))
            + len(visual.get("bottom_ban_regions", [])),
            "player_status_counts": _status_counts(players),
            "ban_status_counts": _status_counts(bans),
            "player_resolution_status": _resolution_status(players, 10),
            "ban_resolution_status": _resolution_status(bans, 10),
            "duration_seconds": time.perf_counter() - started,
        },
    }


def _manifest_items(
    manifest: dict[str, Any], source_root: Path, config_root: Path
) -> list[BatchItem]:
    entries = manifest.get("entries")
    if not isinstance(entries, list):
        raise ValueError("Manifest entries must be an array.")

    items: list[BatchItem] = []
    for entry in entries:
        game_key = entry.get("gameKey")
        source_folder = entry.get("sourceFolder")
        source_hash = entry.get("sourceHash")
        roles = entry.get("roles")
        scoreboards = roles.get("scoreboard") if isinstance(roles, dict) else None
        if not isinstance(game_key, str) or not game_key:
            raise ValueError("Manifest entry is missing gameKey.")
        if not isinstance(source_folder, str) or not source_folder:
            raise ValueError(f"{game_key}: sourceFolder is missing")
        if not isinstance(source_hash, str) or len(source_hash) != 64:
            raise ValueError(f"{game_key}: sourceHash is invalid")
        if not isinstance(scoreboards, list) or len(scoreboards) != 1:
            raise ValueError(f"{game_key}: expected exactly one scoreboard source")

        scoreboard_path = source_root / source_folder / scoreboards[0]
        config_path = config_root / f"{game_key}.config.json"
        if not scoreboard_path.is_file():
            raise FileNotFoundError(scoreboard_path)
        if not config_path.is_file():
            raise FileNotFoundError(config_path)
        items.append(
            BatchItem(
                game_key=game_key,
                source_folder=source_folder,
                scoreboard_path=str(scoreboard_path.resolve()),
                config_path=str(config_path.resolve()),
                expected_source_hash=source_hash.lower(),
            )
        )
    return sorted(items, key=lambda item: item.game_key.lower())


def _result_path(output_dir: Path, game_key: str) -> Path:
    return output_dir / "games" / f"{game_key}.json"


def _load_resumable_result(
    path: Path, item: BatchItem, fingerprint: str
) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        result = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if (
        result.get("schema_version") == SCHEMA_VERSION
        and result.get("result_kind") == "parsegames_visual_recognition"
        and result.get("parser_fingerprint") == fingerprint
        and result.get("game_key") == item.game_key
        and result.get("source_hash") == item.expected_source_hash
    ):
        return result
    return None


def _write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(f"{path.suffix}.tmp")
    temporary.write_text(
        json.dumps(value, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    temporary.replace(path)


def _build_summary(
    *,
    manifest_path: Path,
    fingerprint: str,
    results: list[dict[str, Any]],
    errors: list[dict[str, str]],
) -> dict[str, Any]:
    resolved_bans = sum(
        result["summary"]["ban_resolution_status"] == "resolved" for result in results
    )
    resolved_players = sum(
        result["summary"]["player_resolution_status"] == "resolved"
        for result in results
    )
    return {
        "schema_version": SCHEMA_VERSION,
        "result_kind": "parsegames_visual_recognition_batch",
        "manifest_path": str(manifest_path.resolve()),
        "parser_fingerprint": fingerprint,
        "total": len(results) + len(errors),
        "succeeded": len(results),
        "failed": len(errors),
        "ban_resolved_games": resolved_bans,
        "ban_review_games": len(results) - resolved_bans,
        "player_resolved_games": resolved_players,
        "player_review_games": len(results) - resolved_players,
        "status_counts": {
            "players": {
                status: sum(
                    result["summary"]["player_status_counts"][status]
                    for result in results
                )
                for status in ("accepted", "review", "empty", "missing")
            },
            "bans": {
                status: sum(
                    result["summary"]["ban_status_counts"][status]
                    for result in results
                )
                for status in ("accepted", "review", "empty", "missing")
            },
        },
        "errors": errors,
        "games": [
            {
                "game_key": result["game_key"],
                "source_folder": result["source_folder"],
                **result["summary"],
            }
            for result in sorted(results, key=lambda value: value["game_key"].lower())
        ],
    }


def run(args: argparse.Namespace) -> int:
    manifest_path = args.manifest.resolve()
    source_root = args.source_root.resolve()
    config_root = args.config_root.resolve()
    output_dir = args.output_dir.resolve()
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    items = _manifest_items(manifest, source_root, config_root)
    if args.game_key:
        requested = set(args.game_key)
        available = {item.game_key for item in items}
        missing = sorted(requested - available)
        if missing:
            raise ValueError(f"Unknown --game-key values: {', '.join(missing)}")
        items = [item for item in items if item.game_key in requested]
    fingerprint = parser_fingerprint()
    results: list[dict[str, Any]] = []
    pending: list[BatchItem] = []

    for item in items:
        previous = (
            _load_resumable_result(_result_path(output_dir, item.game_key), item, fingerprint)
            if args.resume
            else None
        )
        if previous is None:
            pending.append(item)
        else:
            results.append(previous)
            print(f"resume {item.game_key}", flush=True)

    errors: list[dict[str, str]] = []
    if pending:
        with ProcessPoolExecutor(max_workers=args.workers) as executor:
            futures = {
                executor.submit(_evaluate_item, item, fingerprint): item for item in pending
            }
            completed = len(results)
            for future in as_completed(futures):
                item = futures[future]
                try:
                    result = future.result()
                    _write_json(_result_path(output_dir, item.game_key), result)
                    results.append(result)
                    status = result["summary"]["ban_resolution_status"]
                    detail = result["summary"]["ban_status_counts"]
                    print(
                        f"[{completed + 1}/{len(items)}] {item.game_key}: "
                        f"bans={status} {detail}",
                        flush=True,
                    )
                except Exception as error:  # noqa: BLE001 - preserve per-game batch progress
                    errors.append({"game_key": item.game_key, "error": str(error)})
                    print(
                        f"[{completed + 1}/{len(items)}] {item.game_key}: ERROR {error}",
                        file=sys.stderr,
                        flush=True,
                    )
                completed += 1

    summary = _build_summary(
        manifest_path=manifest_path,
        fingerprint=fingerprint,
        results=results,
        errors=errors,
    )
    _write_json(output_dir / "summary.json", summary)
    print(json.dumps({key: summary[key] for key in (
        "total",
        "succeeded",
        "failed",
        "ban_resolved_games",
        "ban_review_games",
        "status_counts",
    )}, indent=2))
    return 1 if errors else 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--source-root", type=Path, required=True)
    parser.add_argument("--config-root", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument(
        "--workers",
        type=int,
        default=max(1, min(4, os.cpu_count() or 1)),
    )
    parser.add_argument("--resume", action="store_true")
    parser.add_argument(
        "--game-key",
        action="append",
        help="Evaluate only the named manifest entry; repeat for multiple games.",
    )
    args = parser.parse_args()
    if args.workers < 1 or args.workers > 8:
        parser.error("--workers must be between 1 and 8")
    return args


if __name__ == "__main__":
    raise SystemExit(run(parse_args()))
