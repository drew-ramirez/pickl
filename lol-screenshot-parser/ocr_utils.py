import hashlib
import os
import re
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import pytesseract

# Configure tesseract binary path via env (defaults to Linux path; override for Windows if needed)
_tess_cmd = os.environ.get("TESSERACT_CMD") or "/usr/bin/tesseract"
pytesseract.pytesseract.tesseract_cmd = _tess_cmd


def imread(fp: str) -> np.ndarray:
    img = cv2.imdecode(np.fromfile(fp, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"Failed to read image: {fp}")
    return img


def ocr(img: np.ndarray, psm=6, allow: Optional[str] = None) -> str:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    cfg = f"--oem 3 --psm {psm}"
    if allow:
        cfg += f" -c tessedit_char_whitelist={allow}"
    return pytesseract.image_to_string(rgb, config=cfg)


def ocr_data(img: np.ndarray, psm=6, allow: Optional[str] = None) -> Dict[str, List]:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    cfg = f"--oem 3 --psm {psm}"
    if allow:
        cfg += f" -c tessedit_char_whitelist={allow}"
    return pytesseract.image_to_data(
        rgb, output_type=pytesseract.Output.DICT, config=cfg
    )


def ocr_num_best(
    cell: np.ndarray, allow_digits="0123456789", psm=7
) -> Tuple[Optional[int], str]:
    trials = []

    def _text(nimg):
        return pytesseract.image_to_string(
            cv2.cvtColor(nimg, cv2.COLOR_BGR2RGB),
            config=f"--oem 3 --psm {psm} -c tessedit_char_whitelist={allow_digits}",
        )

    trials.append((cell, _text(cell)))
    up = cv2.resize(cell, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    trials.append((up, _text(up)))
    gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    _, thr = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    thr_bgr = cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR)
    trials.append((thr_bgr, _text(thr_bgr)))
    inv = cv2.bitwise_not(thr_bgr)
    trials.append((inv, _text(inv)))
    best_val, best_txt = None, ""
    for _, txt in trials:
        m = re.search(r"[\d,]+", txt.replace("O", "0"))
        if m:
            cleaned = m.group(0).replace(",", "")
            if not cleaned:
                continue
            val = int(cleaned)
            best_val, best_txt = val, txt
            break
    return best_val, best_txt


def extract_int(text: str) -> Optional[int]:
    if not text:
        return None
    m = re.search(r"[\d,]+", text.replace("O", "0"))
    if not m:
        return None
    cleaned = m.group(0).replace(",", "")
    if not cleaned:
        return None
    return int(cleaned)


# ----------------------------- OcrEngine -----------------------------


def _hash_img(arr: np.ndarray) -> str:
    """ Hash for cache key; uses shape/dtype plus raw bytes."""
    if not arr.flags["C_CONTIGUOUS"]:
        arr = np.ascontiguousarray(arr)
    h = hashlib.sha1()
    h.update(str(arr.shape).encode("ascii"))
    h.update(str(arr.dtype).encode("ascii"))
    h.update(memoryview(arr))
    return h.hexdigest()


class OcrEngine:
    """
    OCR wrapper with memoization.
    - Hashes each crop to avoid re-running Tesseract on identical cells, (what I was doing before)
    - Provides text (string), data (boxes), and text_num (numeric best) helpers.
    """

    def __init__(self):
        self._text_cache: Dict[Tuple[str, int, Optional[str]], str] = {}
        self._data_cache: Dict[Tuple[str, int, Optional[str]], Dict[str, List]] = {}
        self._num_cache: Dict[Tuple[str, int, str], Tuple[Optional[int], str]] = {}

    def text(self, img: np.ndarray, psm: int = 6, allow: Optional[str] = None) -> str:
        key = (_hash_img(img), psm, allow)
        if key in self._text_cache:
            return self._text_cache[key]
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        cfg = f"--oem 3 --psm {psm}"
        if allow:
            cfg += f" -c tessedit_char_whitelist={allow}"
        out = pytesseract.image_to_string(rgb, config=cfg)
        self._text_cache[key] = out
        return out

    def data(
        self, img: np.ndarray, psm: int = 6, allow: Optional[str] = None
    ) -> Dict[str, List]:
        key = (_hash_img(img), psm, allow)
        if key in self._data_cache:
            return self._data_cache[key]
        rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        cfg = f"--oem 3 --psm {psm}"
        if allow:
            cfg += f" -c tessedit_char_whitelist={allow}"
        out = pytesseract.image_to_data(
            rgb, output_type=pytesseract.Output.DICT, config=cfg
        )
        self._data_cache[key] = out
        return out

    def text_num(
        self, cell: np.ndarray, allow_digits: str = "0123456789", psm: int = 7
    ) -> Tuple[Optional[int], str]:
        key = (_hash_img(cell), psm, allow_digits)
        if key in self._num_cache:
            return self._num_cache[key]

        trials = []

        def _text(nimg):
            return pytesseract.image_to_string(
                cv2.cvtColor(nimg, cv2.COLOR_BGR2RGB),
                config=f"--oem 3 --psm {psm} -c tessedit_char_whitelist={allow_digits}",
            )

        trials.append((cell, _text(cell)))
        up = cv2.resize(cell, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        trials.append((up, _text(up)))
        gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
        _, thr = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        thr_bgr = cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR)
        trials.append((thr_bgr, _text(thr_bgr)))
        inv = cv2.bitwise_not(thr_bgr)
        trials.append((inv, _text(inv)))
        best_val, best_txt = None, ""
        candidates: List[Tuple[int, str, int]] = []
        for _, txt in trials:
            cleaned_txt = txt.replace("O", "0")
            nums = re.findall(r"\d{1,3}(?:,\d{3})+|\d{2,6}|\d+", cleaned_txt)
            for n in nums:
                digits = n.replace(",", "")
                if not digits:
                    continue
                try:
                    val = int(digits)
                except ValueError:
                    continue
                candidates.append((val, txt, len(digits)))
        if candidates:
            candidates.sort(key=lambda t: (t[2], t[0]), reverse=True)
            best_val, best_txt, _ = candidates[0]
        self._num_cache[key] = (best_val, best_txt)
        return best_val, best_txt
