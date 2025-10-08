import cv2
import pytesseract
import os
import re
import json
import numpy as np
from dotenv import load_dotenv
from pathlib import Path
from rapidfuzz import process, fuzz

load_dotenv()
pytesseract.pytesseract.tesseract_cmd = os.getenv("TESSERACT_PATH")

screenshot_path = "screenshots/scoreboard.png"
image_source = cv2.imread(screenshot_path)

# each row = one player in the scoreboard
team1_start_y = 267
team2_start_y = 590
row_height = 53
crop_height = 50
rows_per_team = 5
padding_y = 3  # small padding for top/bottom crop edges

# pixel ranges for each stat column (x1, x2)
column_ranges = {
    "name": (201, 450),
    "kda": (755, 950),  # slightly wider for better accuracy
    "cs": (946, 1052),
    "gold": (1052, 1166)
}

# ===================================
# preprocessing + ocr helpers
# ===================================
# soft filtering for text and names
def preprocess_soft(image_bgr):
    grayscale_image = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    filtered = cv2.bilateralFilter(grayscale_image, 5, 30, 30)
    enlarged = cv2.resize(filtered, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    return enlarged

# stronger filtering for numbers
def preprocess_numbers(image_bgr):
    grayscale_image = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    enlarged = cv2.resize(grayscale_image, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    blurred = cv2.medianBlur(enlarged, 3)
    thresholded = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 15, 8
    )
    return thresholded

# run pytesseract OCR with optional whitelist and preprocessing style
def ocr_text(image_bgr, whitelist=None, use_soft=False):
    processed_image = preprocess_soft(image_bgr) if use_soft else preprocess_numbers(image_bgr)
    config = "--psm 7 -l eng"
    if whitelist:
        config += f" -c tessedit_char_whitelist={whitelist}"
    return pytesseract.image_to_string(processed_image, config=config).strip()

# high-contrast digit-only OCR for CS or numbers
def ocr_digits_strong(image_bgr):
    grayscale_image = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    image_height = grayscale_image.shape[0]
    trim_top = int(image_height * 0.15)
    trim_bottom = int(image_height * 0.85)
    cropped = grayscale_image[trim_top:trim_bottom, :]
    enlarged = cv2.resize(cropped, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    _, thresholded = cv2.threshold(enlarged, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    dilated = cv2.dilate(thresholded, np.ones((2, 2), np.uint8), iterations=1)
    ocr_result = pytesseract.image_to_string(
        dilated, config="--psm 7 -l eng -c tessedit_char_whitelist=0123456789"
    )
    digits_only = re.sub(r"[^\d]", "", ocr_result)
    return int(digits_only) if digits_only.isdigit() else None

# ===================================
# parsing helpers
# ===================================

# extract (kills, deaths, assists) from text like "8/2/7"
def parse_kda_triplet(text_input):
    if not text_input:
        return None
    clean_text = re.sub(r"\s+", "", text_input)
    clean_text = re.sub(r"/+", "/", clean_text)
    match_result = re.search(r"(\d+)[/](\d+)[/](\d+)", clean_text)
    if match_result:
        kills, deaths, assists = map(int, match_result.groups())
        return kills, deaths, assists
    return None

# read K/D/A by slicing the KDA box into thirds (kills/deaths/assists)
def read_kda_by_subboxes(kda_image):
    image_height, image_width = kda_image.shape[:2]
    one_third_width = image_width // 3
    horizontal_padding = max(4, image_width // 40)
    subregions = [
        (horizontal_padding, one_third_width - horizontal_padding),
        (one_third_width + horizontal_padding, 2 * one_third_width - horizontal_padding),
        (2 * one_third_width + horizontal_padding, image_width - horizontal_padding)
    ]
    extracted_values = []

    for start_x, end_x in subregions:
        sub_crop = kda_image[:, start_x:end_x]
        numeric_value = ocr_digits_strong(sub_crop)
        if numeric_value is None:
            fallback_text = ocr_text(sub_crop, whitelist="0123456789", use_soft=True)
            digits_only = re.sub(r"[^\d]", "", fallback_text)
            numeric_value = int(digits_only) if digits_only.isdigit() else None
        extracted_values.append(numeric_value)

    if all(value is not None for value in extracted_values):
        return tuple(extracted_values)
    return None

# collect multiple OCR attempts for gold amount
def to_gold_candidates(image_bgr):
    gold_candidates = []

    # first pass
    ocr_raw = ocr_text(image_bgr, whitelist="0123456789,", use_soft=True)
    match = re.search(r"\b(\d{1,2},\d{3})\b", ocr_raw)
    if match:
        gold_candidates.append(int(match.group(1).replace(",", "")))

    digits_only = re.sub(r"[^\d]", "", ocr_raw)
    if digits_only.isdigit():
        gold_candidates.append(int(digits_only))

    # second pass with cropped edges
    image_height, image_width = image_bgr.shape[:2]
    side_padding = max(6, image_width // 15)
    trimmed_crop = image_bgr[:, side_padding:image_width - side_padding]

    ocr_trimmed = ocr_text(trimmed_crop, whitelist="0123456789,", use_soft=True)
    match_trimmed = re.search(r"\b(\d{1,2},\d{3})\b", ocr_trimmed)
    if match_trimmed:
        gold_candidates.append(int(match_trimmed.group(1).replace(",", "")))

    digits_trimmed = re.sub(r"[^\d]", "", ocr_trimmed)
    if digits_trimmed.isdigit():
        gold_candidates.append(int(digits_trimmed))

    return gold_candidates

# choose the most reasonable gold value
def choose_gold(gold_candidates):
    valid_candidates = [c for c in gold_candidates if 0 < c <= 200_000]
    if not valid_candidates:
        return None
    low_range_candidates = [c for c in valid_candidates if c <= 30_000]
    return min(low_range_candidates) if low_range_candidates else min(valid_candidates)

# ===================================
# fuzzy correction for player names
# ===================================

known_players = [
    "Tree Otter", "smøkingQuacc", "CrazyMojo", "JustYikeThings", "sushi",
    "tiewhy", "Gregor Diamond", "Nerf Pantheon", "RushOppa", "chopsticcs"
]

def fuzzy_correct_name(raw_name):
    if not raw_name:
        return raw_name
    match_name, confidence_score, _ = process.extractOne(raw_name, known_players, scorer=fuzz.WRatio)
    return match_name if confidence_score >= 70 else raw_name

def generate_champion_cdn_link(player_name):
    if not player_name:
        return None
    formatted = player_name.replace(" ", "").replace("'", "").lower()
    return f"https://cdn.communitydragon.org/latest/champion/{formatted}/hud/"

# ===================================
# main extraction loop
# ===================================

player_data = []
row_counter = 0

for team_index, team_start_y in enumerate([team1_start_y, team2_start_y]):
    for row_index in range(rows_per_team):
        y_position = team_start_y + row_index * row_height

        name_crop = image_source[y_position - padding_y:y_position + crop_height + padding_y, 201:450]
        kda_crop = image_source[y_position - 6:y_position + crop_height + 6, 755:950]
        cs_crop = image_source[y_position - padding_y:y_position + crop_height + padding_y, 946:1052]
        gold_crop = image_source[y_position - padding_y:y_position + crop_height + padding_y, 1052:1166]

        # brighten bottom team slightly for better OCR
        if team_index == 1:
            kda_crop = cv2.convertScaleAbs(kda_crop, alpha=1.2, beta=15)

        # read player name
        name_soft = ocr_text(name_crop, use_soft=True)
        name_hard = ocr_text(
            name_crop,
            whitelist="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ _.-'",
            use_soft=True,
        )
        chosen_name = max([name_soft, name_hard], key=lambda t: len(t.strip())).strip(" .|~")
        if not chosen_name.strip():
            backup_name = ocr_text(name_crop, use_soft=False)
            chosen_name = backup_name.strip(" .|~")
        corrected_name = fuzzy_correct_name(chosen_name)

        # read kda
        kda_tuple = read_kda_by_subboxes(kda_crop)
        if not kda_tuple:
            text_strong = ocr_text(kda_crop, whitelist="0123456789/", use_soft=False)
            kda_tuple = parse_kda_triplet(text_strong)
        if not kda_tuple:
            text_soft = ocr_text(kda_crop, whitelist="0123456789/", use_soft=True)
            kda_tuple = parse_kda_triplet(text_soft)
        if not kda_tuple:
            debug_filename = f"debug_kda_row{row_counter+1}.png"
            cv2.imwrite(debug_filename, kda_crop)
            print(f"[debug] saved {debug_filename}")

        # read cs
        cs_value = ocr_digits_strong(cs_crop)
        if cs_value is None:
            text_cs = ocr_text(cs_crop, whitelist="0123456789")
            digits_only = re.sub(r"[^\d]", "", text_cs)
            cs_value = int(digits_only) if digits_only.isdigit() else None

        # read gold
        gold_value = choose_gold(to_gold_candidates(gold_crop))

        # compute kda ratio
        kills = deaths = assists = kda_ratio = None
        if kda_tuple:
            kills, deaths, assists = kda_tuple
            kda_ratio = round((kills + assists) / max(1, deaths), 2)

        # save all player data
        cdn_link = generate_champion_cdn_link(corrected_name)

        row_counter += 1
        player_data.append({
            "row": row_counter,
            "team": 1 if team_index == 0 else 2,
            "name": corrected_name,
            "kills": kills,
            "deaths": deaths,
            "assists": assists,
            "kda_ratio": kda_ratio,
            "cs": cs_value,
            "gold": gold_value,
            "champion_cdn": cdn_link
        })

        print(f"row {row_counter}: name={corrected_name}, kda={kda_tuple}, cs={cs_value}, gold={gold_value}, cdn={cdn_link}")

# save results to file
output_path = Path("game_stats.json")
output_path.write_text(json.dumps(player_data, indent=2), encoding="utf-8")
print("\nsaved ->", output_path.resolve())
