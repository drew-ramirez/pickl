import json
import shutil
import sys
from pathlib import Path

import pytest

cv2 = pytest.importorskip("cv2")
np = pytest.importorskip("numpy")

from lol_screenshot_parser import parse_images_folder_detailed  # noqa: E402
from lol_screenshot_parser.diagnostics import (  # noqa: E402
    EXPECTED_PAGES,
    QUALITY_REPORT_SCHEMA_VERSION,
    build_quality_diagnostics,
)
from lol_screenshot_parser.eval import _json_diffs  # noqa: E402
from lol_screenshot_parser.models import ParseConfig, PartialState  # noqa: E402
from lol_screenshot_parser.models import (  # noqa: E402
    STATS1_LABELS,
    STATS2_LABELS,
    STATS3_LABELS,
)
from lol_screenshot_parser.ocr_utils import OcrEngine  # noqa: E402
from lol_screenshot_parser.scoreboard import (  # noqa: E402
    header_info_from_lines,
    parse_scoreboard,
    validate_team_labels,
)
from lol_screenshot_parser.stats import StatsPageReader  # noqa: E402


def _players():
    return [
        {
            "combat": {"kda": "0/0/0"},
            "income_and_minions": {"gold_earned": 0},
        }
        for _ in range(5)
    ]


def _healthy_state_and_result(*, adaptive=False):
    stats_diagnostics = {
        "column_geometry": "portrait_anchors",
        "portrait_anchor_count": 10,
        "detected_row_count": 2,
        "expected_row_count": 2,
        "missing_row_labels": [],
    }
    state = PartialState(
        scoreboard={
            "meta": {
                "result": "Blue Side",
                "date": "11/22/2025",
                "game_time": "23:49",
            },
            "blue_totals": {"kda": (0, 0, 0), "gold": 0},
            "red_totals": {"kda": (0, 0, 0), "gold": 0},
            "_diagnostics": {
                "team_anchors": {"valid": True, "reason": "ok"},
                "player_layout": {"complete": True, "row_count": 10},
                "header": {
                    "adaptive_recovery_used": adaptive,
                    "adaptive_attempts": ["raw_psm6"] if adaptive else [],
                },
            },
        },
        stats1={"_diagnostics": dict(stats_diagnostics)},
        stats2={"_diagnostics": dict(stats_diagnostics)},
        stats3={"_diagnostics": dict(stats_diagnostics)},
    )
    result = {
        "meta": dict(state.scoreboard["meta"]),
        "teams": [
            {"name": "Blue Side", "players": _players()},
            {"name": "Red Side", "players": _players()},
        ],
    }
    page_sources = {
        page: [{"file": f"{page}.png", "classification_source": "filename"}]
        for page in EXPECTED_PAGES
    }
    return state, result, page_sources


@pytest.mark.unit
@pytest.mark.parametrize(
    ("line", "expected"),
    [
        ("Custom 23:49", "23:49"),
        ("Custom23:49", "23:49"),
        ("Custom\t23 : 49", "23:49"),
    ],
)
def test_duration_survives_whitespace_normalization(line, expected):
    assert header_info_from_lines([line])["game_time"] == expected


@pytest.mark.unit
def test_joined_date_text_remains_detectable():
    assert header_info_from_lines(["11/22/2025GameID"])["date"] == "11/22/2025"


@pytest.mark.unit
def test_team_labels_must_support_ten_ordered_rows():
    img = np.zeros((1000, 1600, 3), dtype=np.uint8)
    valid = {"TEAM 1": (240, 50, 260, 500), "TEAM 2": (610, 50, 630, 500)}
    clipped = {"TEAM 1": (500, 50, 520, 500), "TEAM 2": (900, 50, 920, 500)}

    is_valid, _, rows = validate_team_labels(img, valid)
    clipped_valid, _, clipped_rows = validate_team_labels(img, clipped)

    assert is_valid is True
    assert len(rows) == 10
    assert clipped_valid is False
    assert len(clipped_rows) != 10 or any(bottom <= top for top, bottom in clipped_rows)


@pytest.mark.unit
def test_adaptive_header_recovery_is_informational_and_healthy():
    state, result, page_sources = _healthy_state_and_result(adaptive=True)

    report = build_quality_diagnostics(state, page_sources, result)

    assert report["schema_version"] == QUALITY_REPORT_SCHEMA_VERSION
    assert report["status"] == "healthy"
    assert report["bulk_import_eligible"] is True
    assert [issue["code"] for issue in report["issues"]] == [
        "HEADER_ADAPTIVE_RECOVERY_USED"
    ]


@pytest.mark.unit
def test_missing_page_and_player_rows_are_invalid():
    state, result, page_sources = _healthy_state_and_result()
    state.stats2 = None
    page_sources["stats2"] = []
    state.scoreboard["_diagnostics"]["team_anchors"] = {
        "valid": False,
        "reason": "not found",
    }
    state.scoreboard["_diagnostics"]["player_layout"] = {
        "complete": False,
        "row_count": 0,
    }

    report = build_quality_diagnostics(state, page_sources, result)
    codes = {issue["code"] for issue in report["issues"]}

    assert report["status"] == "invalid"
    assert report["bulk_import_eligible"] is False
    assert {"PAGE_MISSING", "TEAM_ANCHORS_UNUSABLE", "PLAYER_LAYOUT_INCOMPLETE"} <= codes


@pytest.mark.unit
def test_missing_cells_and_fallback_columns_require_review():
    state, result, page_sources = _healthy_state_and_result()
    state.stats1["magic_dealt"] = [1] * 9 + [None]
    state.stats1["_diagnostics"]["column_geometry"] = "fixed_fallback"

    report = build_quality_diagnostics(state, page_sources, result)
    codes = {issue["code"] for issue in report["issues"]}

    assert report["status"] == "review"
    assert {"STAT_CELLS_MISSING", "COLUMN_GEOMETRY_FALLBACK"} <= codes


@pytest.mark.unit
def test_missing_metadata_and_numeric_mismatch_require_review():
    state, result, page_sources = _healthy_state_and_result()
    result["meta"] = {"result": None, "date": None, "game_time": None}
    state.scoreboard["blue_totals"]["kda"] = (1, 0, 0)

    report = build_quality_diagnostics(state, page_sources, result)
    codes = {issue["code"] for issue in report["issues"]}

    assert report["status"] == "review"
    assert {
        "META_WINNER_MISSING",
        "META_DATE_MISSING",
        "META_DURATION_MISSING",
        "NUMERIC_CONSISTENCY_FAILED",
    } <= codes


@pytest.mark.unit
def test_cli_writes_sidecar_and_result_before_exit_three(tmp_path, monkeypatch):
    from lol_screenshot_parser import cli

    state, result, page_sources = _healthy_state_and_result()
    report = build_quality_diagnostics(state, page_sources, result)
    report["status"] = "review"
    report["bulk_import_eligible"] = False
    out_path = tmp_path / "game.json"
    report_path = tmp_path / "game.quality.json"

    monkeypatch.setattr(
        cli,
        "load_config",
        lambda *_: ParseConfig("Blue Side", [], [], []),
    )
    monkeypatch.setattr(
        cli,
        "timed_parse_images_folder_detailed",
        lambda *_args, **_kwargs: ({"result": result, "diagnostics": report}, 0.01),
    )
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "cli",
            "--images",
            str(tmp_path),
            "--out",
            str(out_path),
            "--quality-report",
            str(report_path),
            "--require-healthy",
        ],
    )

    with pytest.raises(SystemExit) as exc_info:
        cli.main()

    assert exc_info.value.code == 3
    assert json.loads(out_path.read_text(encoding="utf-8")) == result
    sidecar = json.loads(report_path.read_text(encoding="utf-8"))
    assert sidecar["schema_version"] == QUALITY_REPORT_SCHEMA_VERSION
    assert sidecar["status"] == "review"
    assert sidecar["bulk_import_eligible"] is False


@pytest.mark.ocr
def test_navigation_cropped_scoreboard_remains_exact_and_metadata_complete(tmp_path):
    parser_root = Path(__file__).resolve().parents[1]
    source = parser_root / "screens" / "tcs-fraudboners-game1"
    fixture = tmp_path / "top-cropped"
    fixture.mkdir()
    shutil.copy2(source / "config.json", fixture / "config.json")
    for image_path in source.glob("*.png"):
        image = cv2.imread(str(image_path))
        assert image is not None
        cropped = image[140:] if image_path.name == "scoreboard.png" else image
        assert cv2.imwrite(str(fixture / image_path.name), cropped)

    detailed = parse_images_folder_detailed(
        fixture,
        fixture / "config.json",
        nameorder=True,
    )
    expected = json.loads(
        (parser_root / "out" / "tcs-fraudboners-game1.json").read_text(encoding="utf-8")
    )
    codes = {issue["code"] for issue in detailed["diagnostics"]["issues"]}

    assert list(_json_diffs(expected, detailed["result"])) == []
    assert detailed["diagnostics"]["status"] != "invalid"
    assert "HEADER_ADAPTIVE_RECOVERY_USED" in codes
    assert not {
        "META_WINNER_MISSING",
        "META_DATE_MISSING",
        "META_DURATION_MISSING",
    } & codes


@pytest.mark.ocr
@pytest.mark.parametrize(
    ("filename", "labels", "is_stats1"),
    [
        ("stats1.png", STATS1_LABELS, True),
        ("stats2.png", STATS2_LABELS, False),
        ("stats3.png", STATS3_LABELS, False),
    ],
)
def test_navigation_cropped_stats_pages_keep_anchor_geometry(
    filename, labels, is_stats1
):
    parser_root = Path(__file__).resolve().parents[1]
    image = cv2.imread(
        str(parser_root / "screens" / "tcs-fraudboners-game1" / filename)
    )
    assert image is not None

    reader = StatsPageReader(
        image[140:],
        labels,
        None,
        OcrEngine(),
        is_stats1=is_stats1,
        page_tag=Path(filename).stem,
    )

    assert reader.centers is not None
    assert len(reader.centers) == 10
    missing_rows = set(labels) - set(reader.bands)
    assert missing_rows <= ({"largest_critical_strike"} if filename == "stats2.png" else set())


@pytest.mark.ocr
def test_physically_removed_scoreboard_metadata_is_not_invented():
    parser_root = Path(__file__).resolve().parents[1]
    image = cv2.imread(
        str(parser_root / "screens" / "tcs-fraudboners-game1" / "scoreboard.png")
    )
    assert image is not None

    scoreboard = parse_scoreboard(image[270:], "Red Side")

    assert scoreboard["meta"]["result"] is None
    assert scoreboard["meta"]["date"] is None
    assert scoreboard["meta"]["game_time"] is None
    assert scoreboard["_diagnostics"]["header"]["adaptive_recovery_used"] is True
