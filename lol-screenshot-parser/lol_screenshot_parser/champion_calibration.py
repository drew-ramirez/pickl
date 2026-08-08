"""Risk/coverage calibration helpers for the offline recognizer.

Calibration is intentionally separate from recognition.  A calibration row
contains only a physical slot label and post-recognition evidence; expected
champions are never passed into the recognizer itself.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Iterable


@dataclass(frozen=True)
class CalibrationObservation:
    screen_id: str
    kind: str
    score: float
    margin: float
    correct: bool
    status: str = "review"
    empty: bool = False


@dataclass(frozen=True)
class RiskCoveragePoint:
    score_threshold: float
    margin_threshold: float
    accepted: int
    correct: int
    incorrect: int
    coverage: float
    selective_risk: float


@dataclass(frozen=True)
class CalibrationSelection:
    kind: str
    score_threshold: float
    margin_threshold: float
    coverage: float
    selective_risk: float
    observations: int
    calibration_id: str


def _accepted(row: CalibrationObservation, score: float, margin: float) -> bool:
    return not row.empty and row.score >= score and row.margin >= margin


def risk_coverage_curve(
    observations: Iterable[CalibrationObservation],
    *,
    score_thresholds: Iterable[float] | None = None,
    margin_thresholds: Iterable[float] | None = None,
) -> list[RiskCoveragePoint]:
    rows = list(observations)
    if not rows:
        return []
    scores = sorted(set(float(row.score) for row in rows)) if score_thresholds is None else list(score_thresholds)
    margins = sorted(set(float(row.margin) for row in rows)) if margin_thresholds is None else list(margin_thresholds)
    points = []
    for score in scores:
        for margin in margins:
            accepted = [row for row in rows if _accepted(row, score, margin)]
            correct = sum(row.correct for row in accepted)
            incorrect = len(accepted) - correct
            points.append(
                RiskCoveragePoint(
                    score_threshold=score,
                    margin_threshold=margin,
                    accepted=len(accepted),
                    correct=correct,
                    incorrect=incorrect,
                    coverage=len(accepted) / len(rows),
                    selective_risk=incorrect / len(accepted) if accepted else 0.0,
                )
            )
    return sorted(
        points,
        key=lambda point: (
            point.selective_risk,
            -point.coverage,
            point.score_threshold,
            point.margin_threshold,
        ),
    )


def select_thresholds(
    observations: Iterable[CalibrationObservation],
    *,
    kind: str,
    max_risk: float = 0.0,
    minimum_coverage: float = 0.0,
) -> CalibrationSelection:
    rows = [row for row in observations if row.kind == kind]
    if not rows:
        raise ValueError(f"No calibration observations for {kind!r}.")
    points = [
        point
        for point in risk_coverage_curve(rows)
        if point.selective_risk <= max_risk and point.coverage >= minimum_coverage
    ]
    if not points:
        # No observed threshold pair satisfies both constraints. Return gates
        # just above the observed range so the blocked calibration accepts
        # nothing instead of silently exceeding the requested risk.
        point = RiskCoveragePoint(
            score_threshold=math.nextafter(max(row.score for row in rows), math.inf),
            margin_threshold=math.nextafter(max(row.margin for row in rows), math.inf),
            accepted=0,
            correct=0,
            incorrect=0,
            coverage=0.0,
            selective_risk=0.0,
        )
    else:
        point = max(points, key=lambda item: (item.coverage, -item.score_threshold, -item.margin_threshold))
    calibration_id = (
        f"{kind}:score={point.score_threshold:.6f}:margin={point.margin_threshold:.6f}:"
        f"n={len(rows)}:risk={point.selective_risk:.6f}"
    )
    return CalibrationSelection(
        kind=kind,
        score_threshold=point.score_threshold,
        margin_threshold=point.margin_threshold,
        coverage=point.coverage,
        selective_risk=point.selective_risk,
        observations=len(rows),
        calibration_id=calibration_id,
    )


def leave_one_screen_out(
    observations: Iterable[CalibrationObservation],
    *,
    kind: str,
    max_risk: float = 0.0,
    minimum_coverage: float = 0.0,
) -> list[dict[str, object]]:
    rows = [row for row in observations if row.kind == kind]
    screens = sorted({row.screen_id for row in rows})
    reports: list[dict[str, object]] = []
    for held_out in screens:
        train = [row for row in rows if row.screen_id != held_out]
        test = [row for row in rows if row.screen_id == held_out]
        if not train:
            continue
        selection = select_thresholds(
            train,
            kind=kind,
            max_risk=max_risk,
            minimum_coverage=minimum_coverage,
        )
        accepted = [
            row
            for row in test
            if _accepted(row, selection.score_threshold, selection.margin_threshold)
        ]
        incorrect = sum(not row.correct for row in accepted)
        reports.append(
            {
                "held_out_screen": held_out,
                "score_threshold": selection.score_threshold,
                "margin_threshold": selection.margin_threshold,
                "accepted": len(accepted),
                "correct": sum(row.correct for row in accepted),
                "incorrect": incorrect,
                "coverage": len(accepted) / len(test) if test else 0.0,
                "calibration_id": selection.calibration_id,
            }
        )
    return reports
