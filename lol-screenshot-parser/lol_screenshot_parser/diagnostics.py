import re
from typing import Any, Dict, Iterable, Optional

from .models import PartialState


QUALITY_REPORT_SCHEMA_VERSION = 1
EXPECTED_PAGES = ("scoreboard", "stats1", "stats2", "stats3")
_STATUS_RANK = {"info": 0, "review": 1, "invalid": 2}


def _issue(
    code: str,
    severity: str,
    message: str,
    *,
    page: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    return {
        "code": code,
        "severity": severity,
        "message": message,
        "page": page,
        "details": details or {},
    }


def _stats_page_observations(page: Optional[dict]) -> Dict[str, Any]:
    if not page:
        return {}
    private = page.get("_diagnostics", {})
    missing_cells = []
    for field, values in page.items():
        if field.startswith("_") or not isinstance(values, list):
            continue
        missing_cells.extend(
            {"field": field, "column": column}
            for column, value in enumerate(values)
            if value is None
        )
    return {
        "column_geometry": private.get("column_geometry"),
        "portrait_anchor_count": private.get("portrait_anchor_count", 0),
        "detected_row_count": private.get("detected_row_count", 0),
        "expected_row_count": private.get("expected_row_count", 0),
        "missing_row_labels": private.get("missing_row_labels", []),
        "missing_stat_cell_count": len(missing_cells),
        "missing_stat_cells": missing_cells,
    }


def _scoreboard_observations(scoreboard: Optional[dict]) -> Dict[str, Any]:
    if not scoreboard:
        return {}
    private = scoreboard.get("_diagnostics", {})
    return {
        "team_anchors": private.get("team_anchors", {}),
        "player_layout": private.get("player_layout", {}),
        "header": private.get("header", {}),
        "visual_recognition": _visual_observations(
            scoreboard.get("visual_recognition", {})
        ),
    }


def _visual_observations(visual: Optional[dict]) -> Dict[str, Any]:
    if not isinstance(visual, dict) or not visual:
        return {}
    player_matches = visual.get("player_matches", [])
    top_bans = visual.get("top_bans", [])
    bottom_bans = visual.get("bottom_bans", [])
    matches = [
        match
        for group in (player_matches, top_bans, bottom_bans)
        if isinstance(group, list)
        for match in group
        if isinstance(match, dict)
    ]
    return {
        "catalog_version": visual.get("catalog_version"),
        "catalog_id": visual.get("catalog_id"),
        "roster_hash": visual.get("roster_hash"),
        "recognizer_profile": visual.get("recognizer_profile"),
        "recognizer_profile_hash": visual.get("recognizer_profile_hash"),
        "calibration_id": visual.get("calibration_id"),
        "player_region_count": len(visual.get("player_regions", [])),
        "top_ban_region_count": len(visual.get("top_ban_regions", [])),
        "bottom_ban_region_count": len(visual.get("bottom_ban_regions", [])),
        "accepted_count": sum(match.get("status") == "accepted" for match in matches),
        "review_count": sum(match.get("status") == "review" for match in matches),
        "empty_count": sum(match.get("status") == "empty" for match in matches),
        "matches": matches,
    }


def _page_observations(state: PartialState, page: str) -> Dict[str, Any]:
    parsed = getattr(state, page)
    if page == "scoreboard":
        return _scoreboard_observations(parsed)
    return _stats_page_observations(parsed)


def _result_structure_issue(result: Optional[dict]) -> Optional[Dict[str, Any]]:
    if not isinstance(result, dict):
        return _issue(
            "OUTPUT_STRUCTURE_UNUSABLE",
            "invalid",
            "The parser could not produce the public game result.",
        )
    if result.get("result_kind") == "screenshot_draft":
        rows = result.get("rows")
        expected_ids = {
            *(f"team1:{index}" for index in range(5)),
            *(f"team2:{index}" for index in range(5)),
        }
        row_ids = {
            row.get("row_id") for row in rows or [] if isinstance(row, dict)
        }
        if (
            result.get("schema_version") != 1
            or not isinstance(result.get("meta"), dict)
            or not isinstance(result.get("physical_teams"), dict)
            or not isinstance(rows, list)
            or len(rows) != 10
            or row_ids != expected_ids
        ):
            return _issue(
                "OUTPUT_STRUCTURE_UNUSABLE",
                "invalid",
                "The screenshot draft does not contain ten unique physical rows.",
            )
        return None
    teams = result.get("teams")
    if not isinstance(result.get("meta"), dict) or not isinstance(teams, list) or len(teams) != 2:
        return _issue(
            "OUTPUT_STRUCTURE_UNUSABLE",
            "invalid",
            "The parsed result is missing the required meta or two-team structure.",
        )
    if any(
        not isinstance(team, dict)
        or not isinstance(team.get("players"), list)
        or len(team["players"]) != 5
        for team in teams
    ):
        return _issue(
            "OUTPUT_STRUCTURE_UNUSABLE",
            "invalid",
            "The parsed result does not contain five players for each team.",
        )
    return None


def _parse_kda(value: Any) -> Optional[tuple[int, int, int]]:
    if not isinstance(value, str):
        return None
    match = re.fullmatch(r"(\d+)/(\d+)/(\d+)", value.replace(" ", ""))
    if not match:
        return None
    return tuple(int(component) for component in match.groups())


def _sum_player_kdas(players: Iterable[dict]) -> Optional[tuple[int, int, int]]:
    total = [0, 0, 0]
    for player in players:
        parsed = _parse_kda(player.get("combat", {}).get("kda"))
        if parsed is None:
            return None
        for index, value in enumerate(parsed):
            total[index] += value
    return tuple(total)


def _numeric_consistency_issues(
    state: PartialState, result: Optional[dict]
) -> list[Dict[str, Any]]:
    if not state.scoreboard or not isinstance(result, dict):
        return []
    if result.get("result_kind") == "screenshot_draft":
        issues = []
        for physical_team in ("team1", "team2"):
            rows = [
                row
                for row in result.get("rows", [])
                if row.get("physical_team") == physical_team
            ]
            totals = result.get("physical_teams", {}).get(physical_team, {}).get("totals", {})
            expected_kda = totals.get("kda")
            actual_kda = _sum_player_kdas(
                {"combat": row.get("stats", {}).get("combat", {})} for row in rows
            )
            if (
                isinstance(expected_kda, list)
                and len(expected_kda) == 3
                and all(isinstance(value, int) for value in expected_kda)
                and actual_kda is not None
                and tuple(expected_kda) != actual_kda
            ):
                issues.append(
                    _issue(
                        "NUMERIC_CONSISTENCY_FAILED",
                        "review",
                        f"{physical_team} mapped player KDA does not match its scoreboard total.",
                        page="stats1",
                        details={
                            "check": "physical_team_kda",
                            "physical_team": physical_team,
                            "scoreboard": expected_kda,
                            "player_sum": list(actual_kda),
                        },
                    )
                )
            player_gold = [
                row.get("stats", {})
                .get("income_and_minions", {})
                .get("gold_earned")
                for row in rows
            ]
            expected_gold = totals.get("gold")
            if (
                isinstance(expected_gold, int)
                and len(player_gold) == 5
                and all(isinstance(value, int) for value in player_gold)
                and sum(player_gold) != expected_gold
            ):
                issues.append(
                    _issue(
                        "NUMERIC_CONSISTENCY_FAILED",
                        "review",
                        f"{physical_team} mapped player gold does not match its scoreboard total.",
                        page="stats3",
                        details={
                            "check": "physical_team_gold",
                            "physical_team": physical_team,
                            "scoreboard": expected_gold,
                            "player_sum": sum(player_gold),
                        },
                    )
                )
        return issues
    result_teams = {
        team.get("name"): team
        for team in result.get("teams", [])
        if isinstance(team, dict)
    }
    issues = []
    for side, totals_key in (("Blue Side", "blue_totals"), ("Red Side", "red_totals")):
        team = result_teams.get(side)
        if not team:
            continue
        scoreboard_totals = state.scoreboard.get(totals_key, {})
        expected_kda = scoreboard_totals.get("kda")
        actual_kda = _sum_player_kdas(team.get("players", []))
        if (
            isinstance(expected_kda, (list, tuple))
            and len(expected_kda) == 3
            and all(isinstance(value, int) for value in expected_kda)
            and actual_kda is not None
            and tuple(expected_kda) != actual_kda
        ):
            issues.append(
                _issue(
                    "NUMERIC_CONSISTENCY_FAILED",
                    "review",
                    f"{side} player KDA does not match the scoreboard total.",
                    page="scoreboard",
                    details={
                        "check": "team_kda",
                        "team": side,
                        "scoreboard": list(expected_kda),
                        "player_sum": list(actual_kda),
                    },
                )
            )

        player_gold = [
            player.get("income_and_minions", {}).get("gold_earned")
            for player in team.get("players", [])
        ]
        expected_gold = scoreboard_totals.get("gold")
        if (
            isinstance(expected_gold, int)
            and len(player_gold) == 5
            and all(isinstance(value, int) for value in player_gold)
            and sum(player_gold) != expected_gold
        ):
            issues.append(
                _issue(
                    "NUMERIC_CONSISTENCY_FAILED",
                    "review",
                    f"{side} player gold does not match the scoreboard total.",
                    page="stats3",
                    details={
                        "check": "team_gold",
                        "team": side,
                        "scoreboard": expected_gold,
                        "player_sum": sum(player_gold),
                    },
                )
            )
    return issues


def build_quality_diagnostics(
    state: PartialState,
    page_sources: Dict[str, list[Dict[str, str]]],
    result: Optional[dict],
) -> Dict[str, Any]:
    """Build the stable, versioned quality sidecar for one parsed game."""
    issues: list[Dict[str, Any]] = []
    pages = []

    for page in EXPECTED_PAGES:
        sources = page_sources.get(page, [])
        parsed = getattr(state, page) is not None
        pages.append(
            {
                "page": page,
                "status": "parsed" if parsed else "missing",
                "file": sources[0]["file"] if sources else None,
                "classification_source": sources[0]["classification_source"]
                if sources
                else None,
                "observations": _page_observations(state, page),
            }
        )
        if not parsed:
            issues.append(
                _issue(
                    "PAGE_MISSING",
                    "invalid",
                    f"Required {page} page was not found.",
                    page=page,
                )
            )
        if len(sources) > 1:
            issues.append(
                _issue(
                    "PAGE_DUPLICATE",
                    "invalid",
                    f"More than one image was assigned to {page}.",
                    page=page,
                    details={"files": [source["file"] for source in sources]},
                )
            )

    scoreboard_diag = (state.scoreboard or {}).get("_diagnostics", {})
    anchors = scoreboard_diag.get("team_anchors", {})
    if state.scoreboard and not anchors.get("valid", False):
        issues.append(
            _issue(
                "TEAM_ANCHORS_UNUSABLE",
                "invalid",
                "TEAM 1 and TEAM 2 do not form a usable ordered scoreboard layout.",
                page="scoreboard",
                details={"reason": anchors.get("reason", "not found")},
            )
        )
    player_layout = scoreboard_diag.get("player_layout", {})
    if state.scoreboard and not player_layout.get("complete", False):
        issues.append(
            _issue(
                "PLAYER_LAYOUT_INCOMPLETE",
                "invalid",
                "The scoreboard does not provide ten anchor-backed player rows.",
                page="scoreboard",
                details={"row_count": player_layout.get("row_count", 0)},
            )
        )
    header_diag = scoreboard_diag.get("header", {})
    if header_diag.get("adaptive_recovery_used"):
        issues.append(
            _issue(
                "HEADER_ADAPTIVE_RECOVERY_USED",
                "info",
                "Metadata was recovered from the adaptive upper scoreboard region.",
                page="scoreboard",
                details={"attempts": header_diag.get("adaptive_attempts", [])},
            )
        )

    visual_diag = scoreboard_diag.get("visual_recognition", {})
    if visual_diag:
        expected_players = 10
        expected_bans = 5
        if (
            visual_diag.get("player_region_count") != expected_players
            or visual_diag.get("top_ban_region_count") != expected_bans
            or visual_diag.get("bottom_ban_region_count") != expected_bans
        ):
            issues.append(
                _issue(
                    "CHAMPION_GEOMETRY_INCOMPLETE",
                    "review",
                    "Champion recognition did not produce ten player and ten ban regions.",
                    page="scoreboard",
                    details={
                        "players": visual_diag.get("player_region_count", 0),
                        "top_bans": visual_diag.get("top_ban_region_count", 0),
                        "bottom_bans": visual_diag.get("bottom_ban_region_count", 0),
                    },
                )
            )
        if visual_diag.get("review_count", 0):
            issues.append(
                _issue(
                    "CHAMPION_RECOGNITION_REVIEW",
                    "review",
                    "One or more champion or ban slots require human review.",
                    page="scoreboard",
                    details={
                        "review_count": visual_diag["review_count"],
                        "matches": [
                            match
                            for match in visual_diag.get("matches", [])
                            if match.get("status") == "review"
                        ],
                    },
                )
            )

    for page in EXPECTED_PAGES[1:]:
        parsed = getattr(state, page)
        if not parsed:
            continue
        observations = _stats_page_observations(parsed)
        if observations.get("detected_row_count", 0) == 0:
            issues.append(
                _issue(
                    "PAGE_WRONG",
                    "invalid",
                    f"The assigned {page} image has no usable stat row labels.",
                    page=page,
                )
            )
        if observations.get("column_geometry") == "fixed_fallback":
            issues.append(
                _issue(
                    "COLUMN_GEOMETRY_FALLBACK",
                    "review",
                    "Fixed column geometry was used because ten portrait anchors were unavailable.",
                    page=page,
                )
            )
        if observations.get("missing_stat_cell_count", 0):
            issues.append(
                _issue(
                    "STAT_CELLS_MISSING",
                    "review",
                    "One or more stat cells were missing before zero normalization.",
                    page=page,
                    details={
                        "count": observations["missing_stat_cell_count"],
                        "cells": observations["missing_stat_cells"],
                    },
                )
            )

    meta = result.get("meta", {}) if isinstance(result, dict) else {}
    is_draft = isinstance(result, dict) and result.get("result_kind") == "screenshot_draft"
    meta_fields = [
        (
            "winner_physical_team" if is_draft else "result",
            "META_WINNER_MISSING",
            "winner",
        ),
        ("date", "META_DATE_MISSING", "date"),
        ("game_time", "META_DURATION_MISSING", "duration"),
    ]
    for field, code, label in meta_fields:
        if not meta.get(field):
            issues.append(
                _issue(
                    code,
                    "review",
                    f"Match {label} could not be recovered from the scoreboard.",
                    page="scoreboard",
                    details={"field": field},
                )
            )

    if is_draft:
        orientation = result.get("orientation", {})
        if orientation.get("status") != "resolved":
            issues.append(
                _issue(
                    "ORIENTATION_UNRESOLVED",
                    "review",
                    "Team 1 must be assigned to Blue Side or Red Side during review.",
                    page="scoreboard",
                )
            )
        name_rows = [
            row.get("row_id")
            for row in result.get("rows", [])
            if row.get("observed_name", {}).get("status") != "accepted"
        ]
        if name_rows:
            issues.append(
                _issue(
                    "PLAYER_NAME_REVIEW",
                    "review",
                    "One or more OCR player names require confirmation.",
                    page="scoreboard",
                    details={"row_ids": name_rows},
                )
            )
        assignment = result.get("stats_assignment", {})
        if assignment.get("status") != "accepted":
            issues.append(
                _issue(
                    "STATS_ASSIGNMENT_REVIEW",
                    "review",
                    "The selected stats-page mapping requires confirmation.",
                    details={
                        "review_reasons": assignment.get("review_reasons", []),
                        "candidates": assignment.get("candidates", []),
                    },
                )
            )

    issues.extend(_numeric_consistency_issues(state, result))
    structure_issue = _result_structure_issue(result)
    if structure_issue:
        issues.append(structure_issue)

    highest = max((_STATUS_RANK[issue["severity"]] for issue in issues), default=0)
    status = "invalid" if highest == 2 else "review" if highest == 1 else "healthy"
    return {
        "schema_version": QUALITY_REPORT_SCHEMA_VERSION,
        "status": status,
        "bulk_import_eligible": status == "healthy",
        "issues": issues,
        "pages": pages,
        "summary": {
            "info": sum(issue["severity"] == "info" for issue in issues),
            "review": sum(issue["severity"] == "review" for issue in issues),
            "invalid": sum(issue["severity"] == "invalid" for issue in issues),
        },
    }
