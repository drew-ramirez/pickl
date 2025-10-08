import cv2
import pytesseract
import os
import re
from dotenv import load_dotenv

load_dotenv()
pytesseract.pytesseract.tesseract_cmd = os.getenv("TESSERACT_PATH")
screenshot_path = "screenshots/scoreboard.png"
image_source = cv2.imread(screenshot_path)

# each row = one player
row_start_y = 267
row_height = 53
row_count = 10
crop_height = 50

# x pixel ranges for each stat column
column_ranges = {
    "kda": (763, 946),
    "cs": (946, 1052),
    "gold": (1052, 1166)
}

# preprocessing helps tesseract read numbers better
def preprocess_number_region(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    gray = cv2.resize(gray, None, fx=2, fy=2)
    gray = cv2.medianBlur(gray, 3)
    return cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                 cv2.THRESH_BINARY, 15, 8)

# read text from a region
def read_text(image_bgr, whitelist=None):
    config = "--psm 7 -l eng"
    if whitelist:
        config += f" -c tessedit_char_whitelist={whitelist}"
    processed = preprocess_number_region(image_bgr)
    return pytesseract.image_to_string(processed, config=config).strip()

# turn something like “8/2/7” into a tuple (8,2,7)
def parse_kda_triplet(text):
    text = re.sub(r"\s+", "", text)
    match = re.search(r"(\d+)[/](\d+)[/](\d+)", text)
    return tuple(map(int, match.groups())) if match else None

# loop over all 10 rows 5 per team
for row_index in range(row_count):
    y = row_start_y + row_index * row_height

    # crop each column area and run ocr
    kda_text = read_text(image_source[y:y+crop_height, 763:946], "0123456789/")
    cs_text = read_text(image_source[y:y+crop_height, 946:1052], "0123456789")
    gold_text = read_text(image_source[y:y+crop_height, 1052:1166], "0123456789,")

    # convert the text to usable values
    parsed_kda = parse_kda_triplet(kda_text)

    # print result for this row
    print(f"row {row_index+1}: kda={parsed_kda}, cs={cs_text}, gold={gold_text}")
