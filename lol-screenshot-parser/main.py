###########################################################
# File: main.py
#
# Description:
# League of Legends scoreboard OCR parser with debug overlay.
# Extracts player stats and detects champion icons using
# template matching from CommunityDragon HUD assets.
###########################################################

import json
from pathlib import Path

import cv2

from helpers.configuration_settings import (
    CHAMPION_ASSET_DIR,
    DEBUG_DRAW,
    SCREENSHOT_PATH,
    column_ranges,
    configure_tesseract_executable_path_from_environment,
    crop_height,
    padding_y,
    row_height,
    rows_per_team,
    team1_start_y,
    team2_start_y,
)
from helpers.champion_template_matching import (
    detect_champion_icon,
    generate_champion_cdn_link,
    load_champion_template_images,
)
from helpers.debug_helpers import save_champion_debug_crops
from helpers.ocr_processing_pipeline import ocr_digits_strong, ocr_text
from helpers.player_name_resolution import fuzzy_correct_name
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


###########################################################
# Main Extraction Routine
###########################################################
def extract_scoreboard_player_data(image_source, champion_templates):
    player_data = []
    row_counter = 0

    source_copy = image_source.copy()

    for team_index, team_y in enumerate([team1_start_y, team2_start_y]):
        for row_index in range(rows_per_team):
            y = team_y + row_index * row_height
            row_counter += 1

            champ_crop = image_source[
                y - padding_y : y + crop_height + padding_y,
                column_ranges["champion"][0] : column_ranges["champion"][1],
            ].copy()
            name_crop = image_source[
                y - padding_y : y + crop_height + padding_y,
                column_ranges["name"][0] : column_ranges["name"][1],
            ].copy()
            kda_crop = image_source[
                y - 6 : y + crop_height + 6,
                column_ranges["kda"][0] : column_ranges["kda"][1],
            ].copy()
            cs_crop = image_source[
                y - padding_y : y + crop_height + padding_y,
                column_ranges["cs"][0] : column_ranges["cs"][1],
            ].copy()
            gold_crop = image_source[
                y - padding_y : y + crop_height + padding_y,
                column_ranges["gold"][0] : column_ranges["gold"][1],
            ].copy()

            if DEBUG_DRAW:
                # champion=blue, name=green, kda=red, cs=yellow, gold=magenta
                cv2.rectangle(
                    source_copy,
                    (140, y - padding_y),
                    (190, y + crop_height + padding_y),
                    (255, 0, 0),
                    1,
                )
                cv2.rectangle(
                    source_copy,
                    (201, y - padding_y),
                    (450, y + crop_height + padding_y),
                    (0, 255, 0),
                    1,
                )
                cv2.rectangle(
                    source_copy,
                    (755, y - 6),
                    (950, y + crop_height + 6),
                    (0, 0, 255),
                    1,
                )
                cv2.rectangle(
                    source_copy,
                    (946, y - padding_y),
                    (1052, y + crop_height + padding_y),
                    (0, 255, 255),
                    1,
                )
                cv2.rectangle(
                    source_copy,
                    (1052, y - padding_y),
                    (1166, y + crop_height + padding_y),
                    (255, 0, 255),
                    1,
                )

            detected_champion = detect_champion_icon(
                champ_crop,
                champion_templates,
                min_score=0.60,
                debug=DEBUG_DRAW,
            )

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
                "champion_cdn": generate_champion_cdn_link(detected_champion),
            }
            player_data.append(player_entry)

            print(
                f"row {row_counter}: champ={detected_champion}, name={corrected_name}, "
                f"kda={kda_tuple}, cs={cs_val}, gold={gold_val}"
                )

    return player_data, source_copy


def evaluate_champion_results(player_data):
    matches = 0
    mismatches = []
    for expected, entry in zip(EXPECTED_CHAMPIONS, player_data):
        detected = (entry.get("champion") or "").lower()
        if detected == expected:
            matches += 1
        else:
            mismatches.append((entry["row"], expected, detected or "None"))

    print(f"[CHECK HERE] Champion pass rate: {matches}/{len(EXPECTED_CHAMPIONS)}")
    if mismatches:
        for row, expected, detected in mismatches:
            print(f"    row {row}: expected={expected}, detected={detected}")


###########################################################
# Entrypoint
###########################################################
def main():
    configure_tesseract_executable_path_from_environment()

    image_source = cv2.imread(SCREENSHOT_PATH)
    if image_source is None:
        raise FileNotFoundError(f"Could not open {SCREENSHOT_PATH}")

    champion_templates = load_champion_template_images(CHAMPION_ASSET_DIR)
    player_data, debug_image = extract_scoreboard_player_data(image_source, champion_templates)
    evaluate_champion_results(player_data)

    if DEBUG_DRAW:
        debug_dir = Path("debug")
        debug_dir.mkdir(exist_ok=True)
        # Save overlay image after rectangles are drawn
        cv2.imwrite(str(debug_dir / "debug_regions.png"), debug_image)
        print(f"[CHECK HERE] Saved overlay image -> {(debug_dir / 'debug_regions.png').as_posix()}")
        # Save preprocessed champion crops, removing any stale files
        save_champion_debug_crops(image_source, destination_dir=debug_dir, clear_directory=True)

    output = Path("game_stats.json")
    output.write_text(json.dumps(player_data, indent=2), encoding="utf-8")
    print("\nSaved ->", output.resolve())


if __name__ == "__main__":
    main()
