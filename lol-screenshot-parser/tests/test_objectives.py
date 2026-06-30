import os
import shutil
from pathlib import Path

import pytest


@pytest.mark.ocr
@pytest.mark.parametrize(
    ("fixture", "expected_top", "expected_bottom"),
    [
        ("tcs-fraudboners-game1", [10, 2, 1, 4, 1, 0], [2, 0, 0, 0, 0, 3]),
        ("tcs-fraudboners-game2", [1, 0, 0, 0, 0, 0], [8, 1, 1, 4, 1, 3]),
        ("tcs-fraudboners-game3", [4, 0, 0, 2, 0, 3], [7, 1, 1, 3, 1, 0]),
    ],
)
def test_scoreboard_objective_reader_uses_visible_rail(
    fixture, expected_top, expected_bottom
):
    pytest.importorskip("cv2")
    pytest.importorskip("pytesseract")
    if not os.environ.get("TESSERACT_CMD") and shutil.which("tesseract") is None:
        pytest.skip("tesseract executable is not available")

    from lol_screenshot_parser.ocr_utils import imread
    from lol_screenshot_parser.scoreboard import read_objectives_six

    parser_root = Path(__file__).resolve().parents[1]
    img = imread(str(parser_root / "screens" / fixture / "scoreboard.png"))

    top, bottom = read_objectives_six(img)

    assert top == expected_top
    assert bottom == expected_bottom
