###########################################################
# File: statistical_parsing_helpers.py
#
# Description:
# Utility routines that interpret OCR output into structured
# scoreboard statistics such as KDA tuples, CS values, and
# sanitized gold totals.
###########################################################

import re

from .ocr_processing_pipeline import ocr_digits_strong, ocr_text

###########################################################
# KDA Parsing
###########################################################
def parse_kda_triplet(text_input):
    if not text_input:
        return None
    clean = re.sub(r"\s+", "", text_input)
    clean = re.sub(r"/+", "/", clean)
    match = re.search(r"(\d+)[/](\d+)[/](\d+)", clean)
    if match:
        return tuple(map(int, match.groups()))
    return None


def read_kda_by_subboxes(kda_image):
    h, w = kda_image.shape[:2]
    one_third = w // 3
    pad = max(4, w // 40)
    subs = [
        (pad, one_third - pad),
        (one_third + pad, 2 * one_third - pad),
        (2 * one_third + pad, w - pad),
    ]
    values = []
    for x1, x2 in subs:
        sub = kda_image[:, x1:x2]
        val = ocr_digits_strong(sub)
        if val is None:
            text = ocr_text(sub, whitelist="0123456789", use_soft=True)
            digits = re.sub(r"[^\d]", "", text)
            val = int(digits) if digits.isdigit() else None
        values.append(val)
    if all(v is not None for v in values):
        return tuple(values)
    return None


###########################################################
# Gold Parsing
###########################################################
def to_gold_candidates(image_bgr):
    cands = []
    text = ocr_text(image_bgr, whitelist="0123456789,", use_soft=True)
    match = re.search(r"\b(\d{1,2},\d{3})\b", text)
    if match:
        cands.append(int(match.group(1).replace(",", "")))
    digits = re.sub(r"[^\d]", "", text)
    if digits.isdigit():
        cands.append(int(digits))
    h, w = image_bgr.shape[:2]
    trim = image_bgr[:, max(6, w // 15):w - max(6, w // 15)]
    text2 = ocr_text(trim, whitelist="0123456789,", use_soft=True)
    match2 = re.search(r"\b(\d{1,2},\d{3})\b", text2)
    if match2:
        cands.append(int(match2.group(1).replace(",", "")))
    digits2 = re.sub(r"[^\d]", "", text2)
    if digits2.isdigit():
        cands.append(int(digits2))
    return cands


def choose_gold(cands):
    valid = [c for c in cands if 0 < c <= 200_000]
    if not valid:
        return None
    low = [c for c in valid if c <= 30_000]
    return min(low) if low else min(valid)


###########################################################
# Role Hint
###########################################################
def infer_role_hint(cs, kills, gold):
    """
    - Treat as 'support' when CS is characteristically low AND
      offensive contribution appears low with modest gold.
    """
    try:
        cs_val = int(cs) if cs is not None else None
    except Exception:
        cs_val = None
    k = int(kills) if kills is not None else 0
    g = int(gold) if gold is not None else 0

    if cs_val is None:
        return None

    # At ~30m games, supports often < 60 CS. Keep conservative thresholds.
    if cs_val < 60 and k <= 3 and g < 11_000:
        return "support"
    return None
