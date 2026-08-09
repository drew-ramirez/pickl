from types import SimpleNamespace

import pytest

cv2 = pytest.importorskip("cv2")
np = pytest.importorskip("numpy")

from lol_screenshot_parser.config import args_for_config, load_config, load_config_from_dict  # noqa: E402
from lol_screenshot_parser.exceptions import ConfigError  # noqa: E402
from lol_screenshot_parser.diagnostics import _numeric_consistency_issues  # noqa: E402
from lol_screenshot_parser.layout import norm_text, rects_from_centers  # noqa: E402
from lol_screenshot_parser.merge import (  # noqa: E402
    assignment_cost,
    assignment_cost_with_scoreboard_stats,
    parse_kills,
    sum_player_kdas,
    to_draft_schema,
    to_schema,
)
from lol_screenshot_parser.models import ParseConfig, PartialState, PlayerMap  # noqa: E402
from lol_screenshot_parser.ocr_utils import extract_int, extract_int_strict  # noqa: E402
from lol_screenshot_parser.stats import (  # noqa: E402
    OcrCandidate,
    assign_ocr_box_to_rect,
    blank_means_zero,
    choose_numeric_candidate,
    extract_kda,
    is_filled_marker,
    max_value_for_row,
)


@pytest.mark.unit
@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("12,345", 12345),
        ("O9", 9),
        ("gold: 1,001", 1001),
        ("no digits", None),
        ("", None),
    ],
)
def test_extract_int(text, expected):
    assert extract_int(text) == expected


@pytest.mark.unit
def test_extract_int_strict_rejects_merged_tokens():
    assert extract_int_strict("12,345") == 12345
    assert extract_int_strict("7913102058163", max_digits=7) is None
    assert extract_int_strict("12 345") is None


@pytest.mark.unit
def test_parse_kills_from_kda():
    assert parse_kills("12/3/4") == 12
    assert parse_kills("12 / 3 / 4") == 12
    assert parse_kills(None) is None
    assert parse_kills("not a kda") is None


@pytest.mark.unit
def test_extract_kda_requires_one_clean_triplet():
    assert extract_kda("10 / 1 / 11") == "10/1/11"
    assert extract_kda("5/1/8 140") == "5/1/8"
    assert extract_kda("5/1/8 6/1/17") is None


@pytest.mark.unit
def test_norm_text_removes_noise_and_lowercases():
    assert norm_text("  Team-1: Blue/Side!!  ") == "team-1 blue/side"


@pytest.mark.unit
def test_assignment_cost_finds_lowest_cost_permutation():
    targets = ["1/0/0", "2/0/0", "3/0/0", "4/0/0", "5/0/0"]
    cols = ["3/0/0", "1/0/0", "5/0/0", "4/0/0", "2/0/0"]

    cost, perm = assignment_cost(targets, cols)

    assert cost == 0
    assert perm == (1, 4, 0, 3, 2)


@pytest.mark.unit
def test_column_rects_are_non_overlapping_and_own_centers():
    centers = [100, 200, 300]
    rects = rects_from_centers(10, 30, centers, 400, wide_digits=True)

    assert rects[0][3] <= rects[1][1]
    assert rects[1][3] <= rects[2][1]
    for center, (_, left, _, right) in zip(centers, rects):
        assert left <= center <= right


@pytest.mark.unit
def test_ocr_box_assignment_rejects_cross_cell_spans():
    rects = [(0, 0, 20, 50), (0, 50, 20, 100)]

    assert assign_ocr_box_to_rect(rects, (4, 10, 15, 30)) == 0
    assert assign_ocr_box_to_rect(rects, (4, 35, 15, 75)) is None
    assert assign_ocr_box_to_rect(rects, (18, 10, 38, 30)) is None


def _candidate(value, raw, confidence, source="page"):
    return OcrCandidate(
        value=value,
        raw_text=raw,
        confidence=confidence,
        source=source,
        row="total_damage_to_turrets",
        column=0,
        psm=7,
        preprocess="norm2" if source == "cell" else "none",
    )


@pytest.mark.unit
@pytest.mark.parametrize(
    ("candidates", "expected"),
    [
        ([_candidate(4782, "4782", 29), _candidate(4752, "4,752", 96, "cell")], 4752),
        ([_candidate(7148, "7148", 69), _candidate(7146, "7,146", 93, "cell")], 7146),
        ([_candidate(34701, "34,701", 64), _candidate(14701, "14,701", 95, "cell")], 14701),
    ],
)
def test_numeric_candidate_arbitration_prefers_stronger_ocr_evidence(candidates, expected):
    assert choose_numeric_candidate(candidates, "total_damage_to_turrets").value == expected


@pytest.mark.unit
@pytest.mark.parametrize("row", ["magic_dealt", "self_mitigated_damage"])
def test_low_confidence_original_cell_does_not_override_normalized_candidate(row):
    candidates = [
        OcrCandidate(
            value=41,
            raw_text="41",
            confidence=0,
            source="cell",
            row=row,
            column=2,
            psm=7,
            preprocess="none",
        ),
        OcrCandidate(
            value=47481,
            raw_text="47,481",
            confidence=96,
            source="cell",
            row=row,
            column=2,
            psm=7,
            preprocess="norm2",
        ),
        OcrCandidate(
            value=471,
            raw_text="471",
            confidence=0,
            source="page",
            row=row,
            column=2,
            psm=6,
            preprocess="none",
        ),
    ]

    assert choose_numeric_candidate(candidates, row).value == 47481


@pytest.mark.unit
@pytest.mark.parametrize("row", ["magic_dealt", "self_mitigated_damage"])
def test_corroborated_original_cell_keeps_field_specific_preference(row):
    candidates = [
        OcrCandidate(
            value=3388,
            raw_text="3388",
            confidence=0,
            source="cell",
            row=row,
            column=4,
            psm=7,
            preprocess="none",
        ),
        OcrCandidate(
            value=3388,
            raw_text="3388",
            confidence=0,
            source="page",
            row=row,
            column=4,
            psm=6,
            preprocess="none",
        ),
        OcrCandidate(
            value=3356,
            raw_text="3,356",
            confidence=95,
            source="cell",
            row=row,
            column=4,
            psm=7,
            preprocess="norm2",
        ),
    ]

    assert choose_numeric_candidate(candidates, row).value == 3388


@pytest.mark.unit
def test_blank_zero_and_row_limits_are_field_specific():
    assert blank_means_zero("control_wards_purchased") is True
    assert blank_means_zero("neutral_minions_killed") is False
    assert max_value_for_row("towers_destroyed") == 5
    assert max_value_for_row("gold_earned") is None


@pytest.mark.unit
def test_sum_player_kdas_from_valid_players():
    players = [
        {"combat": {"kda": "1/2/3"}},
        {"combat": {"kda": "4/5/6"}},
    ]

    assert sum_player_kdas(players) == [5, 7, 9]
    assert sum_player_kdas([{"combat": {"kda": None}}]) is None


@pytest.mark.unit
def test_assignment_uses_scoreboard_gold_and_cs_to_break_missing_kda():
    col_buckets = []
    for gold, cs, neutral in [
        (10000, 20, 0),
        (13323, 184, 12),
        (11411, 178, 0),
        (9000, 30, 0),
        (8000, 40, 0),
    ]:
        col_buckets.append(
            {
                "income_and_minions": {
                    "gold_earned": gold,
                    "minions_killed": cs,
                    "neutral_minions_killed": neutral,
                }
            }
        )
    targets = {"Blue Side": [None, None, None, None, None]}
    stat_targets = {
        "Blue Side": [
            {"gold": None, "cs": None},
            {"gold": 13323, "cs": 196},
            {"gold": 11411, "cs": 178},
            {"gold": None, "cs": None},
            {"gold": None, "cs": None},
        ]
    }

    _, perm = assignment_cost_with_scoreboard_stats(
        "Blue Side", [0, 1, 2, 3, 4], [None] * 5, targets, stat_targets, col_buckets
    )

    assert perm[1] == 1
    assert perm[2] == 2


@pytest.mark.unit
def test_largest_critical_strike_uses_stats1_before_stats2_fallback():
    roster = [
        *(PlayerMap("Blue Side", f"blue{i}", "Ahri") for i in range(5)),
        *(PlayerMap("Red Side", f"red{i}", "Aatrox") for i in range(5)),
    ]
    cfg = ParseConfig("Blue Side", [], [], roster)
    scoreboard_rows = [
        {"team": "Blue Side", "name": f"blue{i}", "kda": f"{i}/0/0"}
        for i in range(5)
    ] + [
        {"team": "Red Side", "name": f"red{i}", "kda": f"{i + 5}/0/0"}
        for i in range(5)
    ]
    state = PartialState(
        scoreboard={
            "meta": {},
            "rows": scoreboard_rows,
            "blue_totals": {"kda": (10, 0, 0), "gold": 0, "objs": [0, 0, 0, 0, 0, 0]},
            "red_totals": {"kda": (35, 0, 0), "gold": 0, "objs": [0, 0, 0, 0, 0, 0]},
        },
        stats1={
            "kda_str_str": [f"{i + 5}/0/0" for i in range(5)]
            + [f"{i}/0/0" for i in range(5)],
            "largest_critical_strike": [10, 11, 12, 13, 14, 20, 21, 22, 23, 24],
        },
        stats2={"largest_critical_strike": [999] * 10},
    )

    parsed = to_schema(state, cfg)

    assert [
        player["damage_dealt"]["largest_critical_strike"]
        for player in parsed["teams"][0]["players"]
    ] == [20, 21, 22, 23, 24]
    assert [
        player["damage_dealt"]["largest_critical_strike"]
        for player in parsed["teams"][1]["players"]
    ] == [10, 11, 12, 13, 14]


@pytest.mark.unit
def test_configless_draft_keeps_physical_rows_and_assigns_stats_columns():
    rows = [
        {
            "row": index,
            "physical_team": "team1" if index < 5 else "team2",
            "physical_slot": index % 5,
            "name": f"player{index}",
            "name_observation": {
                "raw": f" player{index} ",
                "value": f"player{index}",
                "normalized": f"player{index}",
                "confidence": 95.0,
                "status": "accepted",
                "bbox": [10 + index, 20, 20 + index, 120],
            },
            "kda": f"{index}/1/2",
            "cs": 100 + index,
            "gold": 10_000 + index,
            "champion_match": {
                "champion": "Ahri",
                "status": "accepted",
                "score": 0.9,
                "margin": 0.2,
                "bbox": [index, 0, index + 1, 1],
                "candidates": [],
                "view_evidence": [{"large": "diagnostic-only"}],
            },
        }
        for index in range(10)
    ]
    state = PartialState(
        scoreboard={
            "meta": {
                "map": "Summoner's Rift",
                "queue": "Custom",
                "game_time": "31:02",
                "date": "8/1/2026",
                "game_id": None,
                "result_word": "Victory",
            },
            "result_word": "Victory",
            "winner_physical_team": "team1",
            "rows": rows,
            "team1_kda": (10, 5, 10),
            "team2_kda": (35, 5, 10),
            "team1_gold": 50_010,
            "team2_gold": 50_035,
            "team1_objectives": [1, 2, 3, 4, 5, 6],
            "team2_objectives": [6, 5, 4, 3, 2, 1],
            "visual_recognition": {"top_bans": [], "bottom_bans": []},
        },
        stats1={
            "kda_str_str": [f"{index}/1/2" for index in range(5, 10)]
            + [f"{index}/1/2" for index in range(5)]
        },
        stats3={
            "gold_earned": [10_000 + index for index in range(5, 10)]
            + [10_000 + index for index in range(5)],
            "minions_killed": [100 + index for index in range(5, 10)]
            + [100 + index for index in range(5)],
        },
    )

    draft = to_draft_schema(state)

    assert draft["schema_version"] == 1
    assert draft["result_kind"] == "screenshot_draft"
    assert draft["orientation"] == {
        "team1_side": None,
        "status": "unresolved",
        "source": None,
    }
    assert [row["row_id"] for row in draft["rows"]] == [
        *(f"team1:{index}" for index in range(5)),
        *(f"team2:{index}" for index in range(5)),
    ]
    assert [row["stats_column"] for row in draft["rows"][:5]] == [5, 6, 7, 8, 9]
    assert [row["stats_column"] for row in draft["rows"][5:]] == [0, 1, 2, 3, 4]
    assert draft["rows"][0]["observed_name"]["raw"] == " player0 "
    assert "view_evidence" not in draft["rows"][0]["champion_match"]
    assert draft["meta"]["winner_physical_team"] == "team1"

    draft["physical_teams"]["team1"]["totals"]["gold"] = 1
    issues = _numeric_consistency_issues(state, draft)
    assert any(issue["details"].get("check") == "physical_team_gold" for issue in issues)


@pytest.mark.unit
def test_load_config_from_dict_validates_roster():
    with pytest.raises(ConfigError):
        load_config_from_dict({"team1_side": "Blue Side", "roster": []})

    cfg = load_config_from_dict(
        {
            "team1_side": "Red Side",
            "blue_bans": ["Aatrox"],
            "red_bans": ["Braum"],
            "roster": [
                {"team": "Blue Side", "summoner": "one", "champion": "Ahri"},
            ],
        }
    )

    assert cfg.team1_side == "Red Side"
    assert cfg.blue_bans == ["Aatrox"]
    assert cfg.red_bans == ["Braum"]
    assert cfg.roster[0].summoner == "one"


@pytest.mark.unit
def test_config_and_merge_allow_visual_answers_without_human_champion_overrides():
    roster = [
        PlayerMap("Blue Side", f"blue{i}", None) for i in range(5)
    ] + [PlayerMap("Red Side", f"red{i}", None) for i in range(5)]
    roster[0].champion = " Ahri "
    cfg = ParseConfig("Blue Side", None, None, roster)
    rows = [
        {
            "team": team,
            "name": f"{team.split()[0].lower()}{index}",
            "kda": "1/0/0",
            "champion_match": {
                "champion": champion,
                "status": status,
            },
        }
        for team, champions in (
            ("Blue Side", ["Lux", "Garen", "Jinx", "Leona", "Rakan"]),
            ("Red Side", ["Darius", "Evelynn", "Syndra", "Ashe", "Braum"]),
        )
        for index, (champion, status) in enumerate(
            [(value, "accepted") for value in champions]
        )
    ]
    rows[1]["champion_match"] = {"champion": "Wrong", "status": "review"}
    state = PartialState(
        scoreboard={
            "meta": {},
            "rows": rows,
            "blue_totals": {"kda": (5, 0, 0), "gold": 0, "objs": [0] * 6},
            "red_totals": {"kda": (5, 0, 0), "gold": 0, "objs": [0] * 6},
            "visual_recognition": {
                "top_bans": [{"champion": "Vi", "status": "accepted"}],
                "bottom_bans": [{"champion": "Zed", "status": "accepted"}],
            },
        }
    )

    parsed = to_schema(state, cfg)

    assert parsed["teams"][0]["players"][0]["champion"] == "Ahri"
    assert parsed["teams"][0]["players"][1]["champion"] is None
    assert parsed["teams"][0]["players"][2]["champion"] == "Jinx"
    assert parsed["teams"][0]["bans"] == ["Vi", None, None, None, None]
    assert parsed["teams"][1]["bans"] == ["Zed", None, None, None, None]


@pytest.mark.unit
def test_load_config_keeps_cli_overrides(tmp_path):
    config_path = tmp_path / "config.json"
    config_path.write_text(
        """
        {
          "team1_side": "Blue Side",
          "blue_bans": ["Aatrox"],
          "red_bans": ["Braum"],
          "roster": [
            {"team": "Blue Side", "summoner": "one", "champion": "Ahri"}
          ]
        }
        """,
        encoding="utf-8",
    )
    args = SimpleNamespace(
        team1_side="Blue Side",
        blue_bans="Lux,Morgana",
        red_bans="Yone",
        roster_file=None,
    )

    cfg = load_config(str(config_path), args)

    assert cfg.blue_bans == ["Lux", "Morgana"]
    assert cfg.red_bans == ["Yone"]


@pytest.mark.unit
def test_args_for_config_defaults():
    args = args_for_config()
    assert args.team1_side == "Blue Side"
    assert args.blue_bans is None
    assert args.red_bans is None
    assert args.roster_file is None


@pytest.mark.unit
def test_is_filled_marker_detects_first_blood_dot():
    empty = np.zeros((40, 80, 3), dtype=np.uint8)
    marked = empty.copy()
    cv2.circle(marked, (40, 20), 5, (245, 245, 245), thickness=-1)

    assert is_filled_marker(empty) is False
    assert is_filled_marker(marked) is True
