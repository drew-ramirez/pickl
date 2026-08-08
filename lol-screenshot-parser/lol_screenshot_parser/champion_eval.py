"""Sanitized visual-recognition evaluator for trusted screenshot fixtures."""

from __future__ import annotations

import argparse
import difflib
import json
import time
from pathlib import Path
from typing import Any

from .config import load_config_file
from .layout import norm_text
from .ocr_utils import imread
from .parser import load_default_champion_recognizer
from .scoreboard import parse_scoreboard


def _expected_for_row(name: str | None, team: str, roster) -> str | None:
    if not name:
        return None
    candidates = [player for player in roster if player.team == team]
    target = norm_text(name)
    best = max(
        candidates,
        key=lambda player: difflib.SequenceMatcher(
            None, target, norm_text(player.summoner)
        ).ratio(),
        default=None,
    )
    if best is None:
        return None
    ratio = difflib.SequenceMatcher(None, target, norm_text(best.summoner)).ratio()
    return best.champion if ratio >= 0.60 else None


def _expected_bans(cfg, *, side: str) -> list[str]:
    values = cfg.blue_bans if side == "Blue Side" else cfg.red_bans
    return [value for value in (values or []) if isinstance(value, str)]


def evaluate_fixture(fixture: str, parser_root: Path | None = None) -> dict[str, Any]:
    root = parser_root or Path(__file__).resolve().parents[1]
    fixture_dir = root / "screens" / fixture
    expected_cfg = load_config_file(fixture_dir / "config.json")
    image = imread(str(fixture_dir / "scoreboard.png"))
    started = time.perf_counter()
    scoreboard = parse_scoreboard(
        image,
        expected_cfg.team1_side,
        champion_recognizer=load_default_champion_recognizer(),
    )
    duration = time.perf_counter() - started
    visual = scoreboard["visual_recognition"]

    player_rows = []
    for index, (row, match) in enumerate(
        zip(scoreboard.get("rows", []), visual.get("player_matches", []))
    ):
        expected = _expected_for_row(row.get("name"), row.get("team", ""), expected_cfg.roster)
        top = match.get("candidates", [{}])[0].get("display_name") if match.get("candidates") else None
        player_rows.append(
            {
                "row": index,
                "team": row.get("team"),
                "summoner": row.get("name"),
                "expected": expected,
                "predicted": match.get("champion"),
                "top_candidate": top,
                "status": match.get("status"),
                "score": match.get("score"),
                "margin": match.get("margin"),
                "second_candidate": match.get("second_candidate"),
                "candidates": match.get("candidates", []),
            }
        )

    top_side = expected_cfg.team1_side
    bottom_side = "Blue Side" if top_side == "Red Side" else "Red Side"
    top_expected = _expected_bans(expected_cfg, side=top_side)
    bottom_expected = _expected_bans(expected_cfg, side=bottom_side)
    ban_rows = []
    for position, expected_values, key in (
        ("top", top_expected, "top_bans"),
        ("bottom", bottom_expected, "bottom_bans"),
    ):
        for index, match in enumerate(visual.get(key, [])):
            top = match.get("candidates", [{}])[0].get("display_name") if match.get("candidates") else None
            ban_rows.append(
                {
                    "panel": position,
                    "slot": index,
                    "expected": expected_values[index] if index < len(expected_values) else None,
                    "predicted": match.get("champion"),
                    "top_candidate": top,
                    "status": match.get("status"),
                    "score": match.get("score"),
                    "margin": match.get("margin"),
                    "second_candidate": match.get("second_candidate"),
                    "candidates": match.get("candidates", []),
                }
            )

    all_rows = player_rows + ban_rows
    accepted = [row for row in all_rows if row["status"] == "accepted"]
    wrong_accepted = [row for row in accepted if row["predicted"] != row["expected"]]
    return {
        "fixture": fixture,
        "duration": duration,
        "catalog_version": visual.get("catalog_version"),
        "player_regions_found": len(visual.get("player_regions", [])),
        "top_ban_slots_found": len(visual.get("top_ban_regions", [])),
        "bottom_ban_slots_found": len(visual.get("bottom_ban_regions", [])),
        "players": player_rows,
        "bans": ban_rows,
        "summary": {
            "player_top1_correct": sum(row["top_candidate"] == row["expected"] for row in player_rows),
            "player_accepted_correct": sum(
                row["status"] == "accepted" and row["predicted"] == row["expected"]
                for row in player_rows
            ),
            "player_review_count": sum(row["status"] == "review" for row in player_rows),
            "ban_top1_correct": sum(row["top_candidate"] == row["expected"] for row in ban_rows),
            "ban_accepted_correct": sum(
                row["status"] == "accepted" and row["predicted"] == row["expected"]
                for row in ban_rows
            ),
            "ban_review_count": sum(row["status"] == "review" for row in ban_rows),
            "empty_ban_count": sum(row["status"] == "empty" for row in ban_rows),
            "incorrect_accepted_count": len(wrong_accepted),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate offline champion recognition.")
    parser.add_argument("--fixture", default="tcs-fraudboners-game1")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--benchmark", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    fixtures = sorted(
        path.stem
        for path in (root / "out").glob("*.json")
        if not path.name.endswith(".review.json")
    ) if args.all else [args.fixture]
    reports = [evaluate_fixture(fixture, root) for fixture in fixtures]
    print("Fixture | Player top-1 | Player accepted | Ban top-1 | Ban accepted | Reviews | Runtime")
    for report in reports:
        summary = report["summary"]
        print(
            f"{report['fixture']} | {summary['player_top1_correct']}/10 | "
            f"{summary['player_accepted_correct']}/10 | "
            f"{summary['ban_top1_correct']}/10 | {summary['ban_accepted_correct']}/10 | "
            f"{summary['player_review_count'] + summary['ban_review_count']} | "
            f"{report['duration']:.2f}s"
        )
        failures = [
            row
            for row in report["players"] + report["bans"]
            if row["status"] != "accepted" or row["predicted"] != row["expected"]
        ]
        for row in failures:
            location = f"row {row['row']}" if "row" in row else f"{row['panel']} slot {row['slot']}"
            print(
                f"  {location}: expected={row['expected']!r} top={row['top_candidate']!r} "
                f"status={row['status']} score={row['score']:.3f} margin={row['margin']:.3f}"
            )
    if any(report["summary"]["incorrect_accepted_count"] for report in reports):
        raise SystemExit(1)
    if args.benchmark:
        print(json.dumps({report["fixture"]: report["duration"] for report in reports}, indent=2))


if __name__ == "__main__":
    main()
