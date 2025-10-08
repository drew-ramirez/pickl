import cv2
import pytesseract
import os
import re
import json
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()
pytesseract.pytesseract.tesseract_cmd = os.getenv("TESSERACT_PATH")

screenshot_path = "screenshots/scoreboard.png"
image_source = cv2.imread(screenshot_path)

# each row = one player
row_start_y = 267
row_height = 53
row_count = 10
crop_height = 50
PAD_Y = 3 # help ocr read better

# x pixel ranges for each stat column
column_ranges = {
    "name": (201, 450),
    "kda": (763, 946),
    "cs": (946, 1052),
    "gold": (1052, 1166)
}

# preprocessing helps tesseract read numbers better
def preprocess_number_region(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    gray = cv2.resize(gray, None, fx=2, fy=2)
    gray = cv2.GaussianBlur(gray, (3, 3), 0)
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return binary

# runs tesseract OCR with optional whitelist (digits only, etc.)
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


###########################################
# draw debug boxes for each OCR region
###########################################

# bgr colors for each column
colors = {"name": (255, 255, 0), "kda": (0, 255, 0), "cs": (255, 0, 0), "gold": (0, 0, 255)}
# yellow = name, green = kda, blue = cs, red = gold

# draw to visualize each region
for row_index in range(row_count):
    y = row_start_y + row_index * row_height
    for stat_name, (x1, x2) in column_ranges.items():
        cv2.rectangle(image_source, (x1, y), (x2, y + crop_height), colors[stat_name], 2)

# show the debug overlay so we can see what regions are being read
cv2.imshow("debug_boxes", image_source)
cv2.waitKey(0)
cv2.destroyAllWindows()


player_data = []  # will store structured data per player

for row_index in range(row_count):
    y = row_start_y + row_index * row_height

    # crop each region with padding to help OCR
    name_crop = image_source[y-PAD_Y:y+crop_height+PAD_Y, 201:450]
    kda_crop = image_source[y-PAD_Y:y+crop_height+PAD_Y, 763:946]
    cs_crop = image_source[y-PAD_Y:y+crop_height+PAD_Y, 946:1052]
    gold_crop = image_source[y-PAD_Y:y+crop_height+PAD_Y, 1052:1166]

    # read each region using tesseract
    name_text = read_text(name_crop)
    kda_text = read_text(kda_crop, "0123456789/")
    cs_text = read_text(cs_crop, "0123456789")
    gold_text = read_text(gold_crop, "0123456789,")

    parsed_kda = parse_kda_triplet(kda_text)

    player_data.append({
        "row": row_index + 1,
        "name": name_text,
        "kda": parsed_kda,
        "cs": cs_text,
        "gold": gold_text
    })

    # print results line by line for visual debugging
    print(f"row {row_index+1}: name={name_text}, kda={parsed_kda}, cs={cs_text}, gold={gold_text}")

###########################################################
# save extracted data as JSON
###########################################################

output_path = Path("game_stats.json")
output_path.write_text(json.dumps(player_data, indent=2), encoding="utf-8")

print("\nsaved ->", output_path.resolve())
