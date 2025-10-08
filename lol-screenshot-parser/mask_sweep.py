###########################################################
# File: mask_sweep.py
#
# Description:
# Batch test different mask configurations for champion
# template matching and print pass rate.
###########################################################

import importlib
from pathlib import Path

import os

import cv2

from helpers import configuration_settings as cfg
from helpers import champion_template_matching as ctm
from helpers.player_name_resolution import fuzzy_correct_name
from helpers.ocr_processing_pipeline import ocr_digits_strong, ocr_text
from helpers.statistical_parsing_helpers import (
    choose_gold,
    parse_kda_triplet,
    read_kda_by_subboxes,
    to_gold_candidates,
)

EXPECTED_CHAMPIONS = [
    "tristana",
    "yuumi",
    "kayle",
    "zed",
    "olaf",
    "kogmaw",
    "taliyah",
    "urgot",
    "vi",
    "leona",
]

MASK_TEST_SETS = [
    {
        "name": "lower_emphasis_base",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 33, 24, 22),
        "fallback": (23, 29, 23, 17),
    },
    {
        "name": "lower_emphasis_tighter_inner",
        "primary": (22, 27, 24, 17),
        "secondary": (25, 33, 24, 21),
        "fallback": (23, 29, 22, 16),
    },
    {
        "name": "lower_emphasis_outer_wider",
        "primary": (22, 27, 25, 18),
        "secondary": (25, 33, 25, 22),
        "fallback": (23, 29, 24, 17),
    },
    {
        "name": "lower_emphasis_secondary_tight",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 32, 24, 21),
        "fallback": (23, 29, 23, 16),
    },
    {
        "name": "lower_emphasis_fallback_small",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 33, 24, 22),
        "fallback": (24, 30, 21, 15),
    },
    {
        "name": "lower_emphasis_fallback_large",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 33, 24, 22),
        "fallback": (23, 28, 24, 18),
    },
    {
        "name": "lower_emphasis_secondary_shift",
        "primary": (22, 27, 24, 18),
        "secondary": (24, 32, 24, 22),
        "fallback": (23, 29, 23, 17),
    },
    {
        "name": "lower_emphasis_secondary_high",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 34, 24, 21),
        "fallback": (23, 30, 22, 16),
    },
    {
        "name": "lower_emphasis_secondary_soft",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 33, 24, 23),
        "fallback": (23, 29, 23, 17),
    },
    {
        "name": "lower_emphasis_primary_upper",
        "primary": (22, 26, 24, 18),
        "secondary": (25, 33, 24, 22),
        "fallback": (23, 28, 23, 17),
    },
    {
        "name": "lower_emphasis_primary_narrow",
        "primary": (22, 27, 23, 17),
        "secondary": (25, 33, 24, 22),
        "fallback": (23, 29, 22, 16),
    },
    {
        "name": "lower_emphasis_secondary_balance",
        "primary": (22, 27, 24, 18),
        "secondary": (25, 33, 24, 22),
        "fallback": (24, 29, 22, 16),
    },
]



def _load_templates_with_masks(primary, secondary, fallback):
    importlib.reload(ctm)
    ctm.PRIMARY_MASK_CONFIG = ctm._build_mask_config(*primary)
    ctm.SECONDARY_MASK_CONFIG = ctm._build_mask_config(*secondary)
    ctm.FALLBACK_MASK_CONFIG = ctm._build_mask_config(*fallback)
    return ctm.load_champion_template_images(cfg.CHAMPION_ASSET_DIR)


def _extract_player_data(image_source, champion_templates):
    player_data = []
    row_counter = 0

    for team_index, team_y in enumerate([cfg.team1_start_y, cfg.team2_start_y]):
        for row_index in range(cfg.rows_per_team):
            y = team_y + row_index * cfg.row_height
            row_counter += 1

            champ_crop = image_source[
                y - cfg.padding_y : y + cfg.crop_height + cfg.padding_y,
                cfg.column_ranges["champion"][0] : cfg.column_ranges["champion"][1],
            ].copy()
            name_crop = image_source[
                y - cfg.padding_y : y + cfg.crop_height + cfg.padding_y,
                cfg.column_ranges["name"][0] : cfg.column_ranges["name"][1],
            ].copy()
            kda_crop = image_source[
                y - 6 : y + cfg.crop_height + 6,
                cfg.column_ranges["kda"][0] : cfg.column_ranges["kda"][1],
            ].copy()
            cs_crop = image_source[
                y - cfg.padding_y : y + cfg.crop_height + cfg.padding_y,
                cfg.column_ranges["cs"][0] : cfg.column_ranges["cs"][1],
            ].copy()
            gold_crop = image_source[
                y - cfg.padding_y : y + cfg.crop_height + cfg.padding_y,
                cfg.column_ranges["gold"][0] : cfg.column_ranges["gold"][1],
            ].copy()

            detected_champion = ctm.detect_champion_icon(champ_crop, champion_templates, min_score=0.60)

            name_soft = ocr_text(name_crop, use_soft=True)
            name_hard = ocr_text(
                name_crop,
                whitelist="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ _.-'",
                use_soft=True,
            )
            chosen_name = max([name_soft, name_hard], key=lambda t: len(t.strip())).strip(" .|~")
            if not chosen_name.strip():
                backup = ocr_text(name_crop, use_soft=False)
                chosen_name = backup.strip(" .|~")
            corrected_name = fuzzy_correct_name(chosen_name)

            kda_tuple = read_kda_by_subboxes(kda_crop)
            if not kda_tuple:
                text = ocr_text(kda_crop, whitelist="0123456789/", use_soft=False)
                kda_tuple = parse_kda_triplet(text)
            if not kda_tuple:
                text = ocr_text(kda_crop, whitelist="0123456789/", use_soft=True)
                kda_tuple = parse_kda_triplet(text)

            cs_val = ocr_digits_strong(cs_crop)
            if cs_val is None:
                text = ocr_text(cs_crop, whitelist="0123456789")
                digits = "".join(ch for ch in text if ch.isdigit())
                cs_val = int(digits) if digits.isdigit() else None

            gold_val = choose_gold(to_gold_candidates(gold_crop))

            kills = deaths = assists = kda_ratio = None
            if kda_tuple:
                kills, deaths, assists = kda_tuple
                kda_ratio = round((kills + assists) / max(1, deaths), 2)

            player_entry = {
                "row": row_counter,
                "team": 1 if team_index == 0 else 2,
                "name": corrected_name,
                "champion": detected_champion,
                "kills": kills,
                "deaths": deaths,
                "assists": assists,
                "kda_ratio": kda_ratio,
                "cs": cs_val,
                "gold": gold_val,
            }
            player_data.append(player_entry)

    return player_data


def summarize_results(label, player_data):
    matches = 0
    mismatches = []
    for expected, entry in zip(EXPECTED_CHAMPIONS, player_data):
        detected = (entry.get("champion") or "").lower()
        if detected == expected:
            matches += 1
        else:
            mismatches.append((entry["row"], expected, detected or "None"))

    print(f"[CHECK HERE] {label} -> Champion pass rate: {matches}/{len(EXPECTED_CHAMPIONS)}")
    for row, expected, detected in mismatches:
        print(f"    row {row}: expected={expected}, detected={detected}")


def main():
    cfg.DEBUG_DRAW = False
    cfg.configure_tesseract_executable_path_from_environment()
    os.chdir(Path(__file__).resolve().parent)
    image_source = cv2.imread(cfg.SCREENSHOT_PATH)
    if image_source is None:
        raise FileNotFoundError(f"Could not open {cfg.SCREENSHOT_PATH}")

    for test_cfg in MASK_TEST_SETS:
        if not test_cfg.get("enabled", True):
            continue
        templates = _load_templates_with_masks(
            test_cfg["primary"],
            test_cfg["secondary"],
            test_cfg["fallback"],
        )
        player_data = _extract_player_data(image_source, templates)
        summarize_results(test_cfg["name"], player_data)


if __name__ == "__main__":
    main()
