###########################################################
# File: debug_helpers.py
#
# Description:
# Utility helpers that dump intermediate champion crops to
# disk so mask and preprocessing tweaks are easy to inspect.
###########################################################

from pathlib import Path
from typing import Iterable, Tuple

import cv2

from .champion_template_matching import PRIMARY_MASK_CONFIG, _preprocess_subject
from .configuration_settings import (
    column_ranges,
    crop_height,
    padding_y,
    row_height,
    rows_per_team,
    team1_start_y,
    team2_start_y,
)


def _team_rows() -> Iterable[Tuple[int, int]]:
    """Yield tuples of (team_number, base_row_y) for both teams."""
    yield 1, team1_start_y
    yield 2, team2_start_y


def save_champion_debug_crops(
    image_source,
    destination_dir=Path("."),
    *,
    prefix="debug_champion",
    include_preprocessed_alias=True,
    clear_directory=False,
):
    """
    Persist champion crops after preprocessing to PNG files.
    """
    destination_dir = Path(destination_dir)
    destination_dir.mkdir(parents=True, exist_ok=True)

    if clear_directory:
        for stale in destination_dir.glob("*.png"):
            stale.unlink(missing_ok=True)
        for stale in destination_dir.glob("*.jpg"):
            stale.unlink(missing_ok=True)
        for stale in destination_dir.glob("*.jpeg"):
            stale.unlink(missing_ok=True)
        for stale in destination_dir.glob("*.tif"):
            stale.unlink(missing_ok=True)

    champ_start, champ_end = column_ranges["champion"]
    for team_number, base_y in _team_rows():
        for row_idx in range(rows_per_team):
            y = base_y + row_idx * row_height
            crop = image_source[
                y - padding_y : y + crop_height + padding_y,
                champ_start:champ_end,
            ]
            processed = _preprocess_subject(crop, PRIMARY_MASK_CONFIG)

            out_name = f"{prefix}_team{team_number}_row{row_idx + 1}.png"
            out_path = destination_dir / out_name
            out_path.write_bytes(cv2.imencode(".png", processed)[1].tobytes())

            if include_preprocessed_alias and team_number == 1:
                legacy_name = destination_dir / f"preprocessed_row{row_idx + 1}.png"
                legacy_name.write_bytes(cv2.imencode(".png", processed)[1].tobytes())
