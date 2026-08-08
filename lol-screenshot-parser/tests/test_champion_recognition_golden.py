from pathlib import Path

import pytest


@pytest.mark.ocr
@pytest.mark.parametrize(
    "fixture",
    [
        "tcs-fraudboners-game1",
        "tcs-fraudboners-game2",
        "tcs-fraudboners-game3",
    ],
)
def test_sanitized_visual_recognition_golden_fixture(fixture):
    from lol_screenshot_parser.champion_eval import evaluate_fixture

    report = evaluate_fixture(fixture, Path(__file__).resolve().parents[1])
    summary = report["summary"]
    assert report["player_regions_found"] == 10
    assert report["top_ban_slots_found"] == 5
    assert report["bottom_ban_slots_found"] == 5
    assert summary["player_top1_correct"] == 10
    assert summary["player_accepted_correct"] == 10
    assert summary["ban_top1_correct"] == 10
    assert summary["ban_accepted_correct"] == 10
    assert summary["player_review_count"] == 0
    assert summary["ban_review_count"] == 0
    assert summary["incorrect_accepted_count"] == 0
