import os
import shutil
from pathlib import Path

import numpy as np
import pytest


FIXTURES = [
    "tcs-fraudboners-game1",
    "tcs-fraudboners-game2",
    "tcs-fraudboners-game3",
]


def _require_ocr():
    pytest.importorskip("cv2")
    pytest.importorskip("pytesseract")
    if not os.environ.get("TESSERACT_CMD") and shutil.which("tesseract") is None:
        pytest.skip("tesseract executable is not available")


@pytest.mark.ocr
@pytest.mark.parametrize("fixture", FIXTURES)
def test_scoreboard_icon_geometry_is_row_and_panel_anchored(fixture):
    _require_ocr()
    from lol_screenshot_parser.ocr_utils import imread
    from lol_screenshot_parser.scoreboard import find_team_labels, scoreboard_row_bands
    from lol_screenshot_parser.scoreboard_icons import (
        locate_ban_slots,
        locate_player_portraits,
        locate_side_panels,
    )

    parser_root = Path(__file__).resolve().parents[1]
    image = imread(str(parser_root / "screens" / fixture / "scoreboard.png"))
    labels = find_team_labels(image)
    rows = scoreboard_row_bands(image, labels)
    portraits = locate_player_portraits(image, rows)
    panels = locate_side_panels(image)
    slots = [slot for panel in panels for slot in locate_ban_slots(image, panel)]

    assert len(rows) == 10
    assert len(portraits) == 10
    assert [region.row_index for region in portraits] == list(range(10))
    assert len({region.bbox for region in portraits}) == 10
    assert len(panels) == 2
    assert len(slots) == 10
    assert sum(slot.panel_position == "top" for slot in slots) == 5
    assert sum(slot.panel_position == "bottom" for slot in slots) == 5
    assert len({(slot.panel_position, slot.slot_index) for slot in slots}) == 10
    assert all(
        bottom > top and right > left
        for top, left, bottom, right in [region.bbox for region in portraits]
        + [slot.bbox for slot in slots]
    )


@pytest.mark.unit
def test_team_labels_use_narrow_gutter_before_wide_row_ocr(monkeypatch):
    import lol_screenshot_parser.scoreboard as scoreboard

    image = np.zeros((1000, 1000, 3), dtype=np.uint8)

    def fake_ocr_lines(_image, x1_pct, x2_pct, *_args, **_kwargs):
        if x2_pct == 0.22:
            return [
                ("TEAM 1", (50, 40, 70, 200)),
                ("TEAM 2", (500, 40, 520, 200)),
            ]
        return [("TEAM 1", (220, 0, 260, 600)), ("TEAM 2", (700, 0, 740, 600))]

    monkeypatch.setattr(scoreboard, "ocr_lines_from_region", fake_ocr_lines)

    labels = scoreboard.find_team_labels(image)

    assert labels == {
        "TEAM 1": (50, 40, 70, 200),
        "TEAM 2": (500, 40, 520, 200),
    }


@pytest.mark.unit
def test_small_ban_slots_recover_square_from_inner_frame(monkeypatch):
    import lol_screenshot_parser.scoreboard_icons as icons
    from lol_screenshot_parser.models import SidePanelLayout

    image = np.zeros((700, 1000, 3), dtype=np.uint8)
    panel = SidePanelLayout(
        position="top",
        label_bbox=(70, 780, 100, 980),
        content_bbox=(70, 760, 350, 990),
        ban_area_bbox=(112, 790, 212, 985),
    )
    # The contour starts four pixels below the slot and misses the outer frame.
    contour = np.array([[27, 8], [60, 8], [60, 33], [27, 33]], dtype=np.int32)
    monkeypatch.setattr(icons.cv2, "findContours", lambda *_args: ([contour], None))
    slot = icons.locate_ban_slots(image, panel)[0]
    top, left, bottom, right = slot.bbox
    assert slot.source == "detected"
    assert bottom - top == right - left == 34
    assert (top, left) == (116, 817)
    assert not slot.clipped
