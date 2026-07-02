import shutil
from pathlib import Path

import pytest


@pytest.mark.ocr
@pytest.mark.parametrize(
    "fixture",
    ["Game1", "tcs-fraudboners-game1", "tcs-fraudboners-game2", "tcs-fraudboners-game3"],
)
def test_golden_eval_fixtures(fixture):
    pytest.importorskip("cv2")
    pytest.importorskip("pytesseract")
    if shutil.which("tesseract") is None:
        pytest.skip("tesseract executable is not available")

    from lol_screenshot_parser.eval import eval_fixture

    result = eval_fixture(fixture, parser_root=Path(__file__).resolve().parents[1])

    assert result.diffs == []


@pytest.mark.unit
def test_compact_expected_expands_checked_sections_only():
    from lol_screenshot_parser.eval import _expand_expected

    expanded = _expand_expected(
        {
            "format": "compact-player-stats-v1",
            "partial": True,
            "meta": {"result": "Blue Side"},
            "teams": [
                {
                    "name": "Blue Side",
                    "kills_deaths_assists": [1, 2, 3],
                    "team_gold_earned_display": 12345,
                    "objectives_from_scoreboard_order": [1, 0, 0, 0, 0, 0],
                    "bans": ["Aatrox"],
                    "players": [
                        {
                            "team": "Blue Side",
                            "summoner": "one",
                            "champion": "Ahri",
                            "combat": ["1/2/3", 0, 1, 9, True],
                            "vision": {"vision_score": 11},
                        }
                    ],
                }
            ],
        }
    )

    player = expanded["teams"][0]["players"][0]
    assert player["combat"]["kda"] == "1/2/3"
    assert player["combat"]["first_blood"] is True
    assert player["combat"]["first_blood_kill"] is True
    assert player["vision"] == {"vision_score": 11}
    assert "damage_dealt" not in player


@pytest.mark.unit
def test_json_diffs_reports_paths_and_can_ignore_extra_keys():
    from lol_screenshot_parser.eval import _json_diffs

    expected = {"teams": [{"name": "Blue Side", "gold": 100}]}
    actual = {"teams": [{"name": "Blue Side", "gold": 101, "extra": True}]}

    strict = list(_json_diffs(expected, actual))
    relaxed = list(_json_diffs(expected, actual, strict_extra=False))

    assert [diff.path for diff in strict] == ["$.teams[0].extra", "$.teams[0].gold"]
    assert [diff.path for diff in relaxed] == ["$.teams[0].gold"]
