"""Calibrate global champion score/margin gates from evaluation reports.

Reports contain physical scoreboard-row labels and post-recognition evidence;
the recognizer is never given these labels while producing its candidates.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
if str(PACKAGE_ROOT) not in sys.path:
    sys.path.insert(0, str(PACKAGE_ROOT))

from lol_screenshot_parser.champion_calibration import (  # noqa: E402
    CalibrationObservation,
    leave_one_screen_out,
    select_thresholds,
)


def _observations(report: dict[str, Any]) -> list[CalibrationObservation]:
    rows: list[CalibrationObservation] = []
    screen_id = str(report.get("fixture", "unknown"))
    for kind, key in (("player", "players"), ("ban", "bans")):
        for row in report.get(key, []):
            expected = row.get("expected")
            top = row.get("top_candidate")
            rows.append(
                CalibrationObservation(
                    screen_id=screen_id,
                    kind=kind,
                    score=float(row.get("score") or -1.0),
                    margin=float(row.get("margin") or 0.0),
                    correct=expected is not None and top == expected,
                    status=str(row.get("status", "review")),
                    empty=str(row.get("status")) == "empty",
                )
            )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("results", nargs="+", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--max-risk", type=float, default=0.0)
    parser.add_argument("--minimum-coverage", type=float, default=0.0)
    args = parser.parse_args()

    observations = []
    for path in args.results:
        observations.extend(_observations(json.loads(path.read_text(encoding="utf-8"))))
    selections = {}
    loo = {}
    for kind in ("player", "ban"):
        selection = select_thresholds(
            observations,
            kind=kind,
            max_risk=args.max_risk,
            minimum_coverage=args.minimum_coverage,
        )
        selections[kind] = {
            "score_threshold": selection.score_threshold,
            "margin_threshold": selection.margin_threshold,
            "coverage": selection.coverage,
            "selective_risk": selection.selective_risk,
            "observations": selection.observations,
            "calibration_id": selection.calibration_id,
        }
        loo[kind] = leave_one_screen_out(
            observations,
            kind=kind,
            max_risk=args.max_risk,
            minimum_coverage=args.minimum_coverage,
        )

    payload = {
        "schema": 1,
        "policy": {"max_risk": args.max_risk, "minimum_coverage": args.minimum_coverage},
        "selections": selections,
        "leave_one_screen_out": loo,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
