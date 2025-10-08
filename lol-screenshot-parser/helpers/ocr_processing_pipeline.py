###########################################################
# File: ocr_processing_pipeline.py
#
# Description:
# Preprocessing helpers that prepare scoreboard crops for
# Tesseract OCR, name variants, digits,
# and high contrast nuumber regionss
###########################################################

import re

import cv2
import numpy as np
import pytesseract

###########################################################
# Core Preprocessing Routines
###########################################################
def preprocess_soft(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    filtered = cv2.bilateralFilter(gray, 5, 30, 30)
    return cv2.resize(filtered, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)


def preprocess_numbers(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    enlarged = cv2.resize(gray, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    blurred = cv2.medianBlur(enlarged, 3)
    return cv2.adaptiveThreshold(
        blurred,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        15,
        8,
    )


###########################################################
# OCR Helpers
###########################################################
def ocr_text(image_bgr, whitelist=None, use_soft=False):
    processed = preprocess_soft(image_bgr) if use_soft else preprocess_numbers(image_bgr)
    config = "--psm 7 -l eng"
    if whitelist:
        config += f" -c tessedit_char_whitelist={whitelist}"
    return pytesseract.image_to_string(processed, config=config).strip()


def ocr_digits_strong(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    h = gray.shape[0]
    cropped = gray[int(h * 0.15):int(h * 0.85), :]
    enlarged = cv2.resize(cropped, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    _, thresh = cv2.threshold(enlarged, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    dilated = cv2.dilate(thresh, np.ones((2, 2), np.uint8), iterations=1)
    text = pytesseract.image_to_string(
        dilated,
        config="--psm 7 -l eng -c tessedit_char_whitelist=0123456789",
    )
    digits = re.sub(r"[^\d]", "", text)
    return int(digits) if digits.isdigit() else None

