import hashlib
import os
import re
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import pytesseract

from .exceptions import ImageReadError, OcrConfigurationError, OcrError

_TESSERACT_CONFIGURED = False
_TESSERACT_CMD: Optional[str] = None
_DEFAULT_ENGINE: Optional["OcrEngine"] = None


@dataclass(frozen=True)
class NumericOcrWord:
    text: str
    confidence: float


def _resolve_tesseract_cmd(value: str) -> Optional[str]:
    candidate = value.strip()
    if not candidate:
        return None
    path = Path(candidate)
    if path.is_file():
        return str(path)
    found = shutil.which(candidate)
    return found


def configure_tesseract() -> Optional[str]:
    """Configure pytesseract from a valid env path or PATH discovery."""
    global _TESSERACT_CONFIGURED, _TESSERACT_CMD
    if _TESSERACT_CONFIGURED:
        return _TESSERACT_CMD

    configured = os.environ.get("TESSERACT_CMD")
    if configured:
        resolved = _resolve_tesseract_cmd(configured)
        if not resolved:
            raise OcrConfigurationError(
                "TESSERACT_CMD does not point to an executable Tesseract binary."
            )
    else:
        resolved = shutil.which("tesseract")

    if not resolved:
        raise OcrConfigurationError(
            "Tesseract executable was not found. Set TESSERACT_CMD or add it to PATH."
        )

    pytesseract.pytesseract.tesseract_cmd = resolved
    _TESSERACT_CMD = resolved
    _TESSERACT_CONFIGURED = True
    return resolved


def _ocr_config(psm: int, allow: Optional[str] = None) -> str:
    cfg = f"--oem 3 --psm {psm}"
    if allow:
        cfg += f" -c tessedit_char_whitelist={allow}"
    return cfg


def _image_to_string(img: np.ndarray, psm: int, allow: Optional[str] = None) -> str:
    configure_tesseract()
    try:
        return pytesseract.image_to_string(
            cv2.cvtColor(img, cv2.COLOR_BGR2RGB), config=_ocr_config(psm, allow)
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise OcrConfigurationError(
            "Tesseract executable was not found. Set TESSERACT_CMD or add it to PATH."
        ) from exc
    except pytesseract.TesseractError as exc:
        raise OcrError("Tesseract failed while reading image text.") from exc


def _image_to_data(
    img: np.ndarray, psm: int, allow: Optional[str] = None
) -> Dict[str, List]:
    configure_tesseract()
    try:
        return pytesseract.image_to_data(
            cv2.cvtColor(img, cv2.COLOR_BGR2RGB),
            output_type=pytesseract.Output.DICT,
            config=_ocr_config(psm, allow),
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise OcrConfigurationError(
            "Tesseract executable was not found. Set TESSERACT_CMD or add it to PATH."
        ) from exc
    except pytesseract.TesseractError as exc:
        raise OcrError("Tesseract failed while reading image data.") from exc


def imread(fp: str) -> np.ndarray:
    img = cv2.imdecode(np.fromfile(fp, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ImageReadError(f"Failed to read image: {Path(fp).name}")
    return img


def ocr(img: np.ndarray, psm=6, allow: Optional[str] = None) -> str:
    return _get_default_engine().text(img, psm=psm, allow=allow)


def ocr_data(img: np.ndarray, psm=6, allow: Optional[str] = None) -> Dict[str, List]:
    return _get_default_engine().data(img, psm=psm, allow=allow)


def ocr_num_best(
    cell: np.ndarray, allow_digits="0123456789", psm=7, high_res: bool = False
) -> Tuple[Optional[int], str]:
    return _get_default_engine().text_num(
        cell, allow_digits=allow_digits, psm=psm, high_res=high_res
    )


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


_NUMERIC_TOKEN_RE = re.compile(r"\d{1,3}(?:,\d{3})+|\d+")


def numeric_candidates(text: str, *, max_digits: Optional[int] = None) -> List[Tuple[int, str]]:
    """Return comma-consistent numeric candidates from OCR text."""
    if not text:
        return []
    cleaned = text.replace("O", "0").replace("o", "0").replace(".", ",")
    candidates: List[Tuple[int, str]] = []
    for match in _NUMERIC_TOKEN_RE.finditer(cleaned):
        token = match.group(0)
        digits = token.replace(",", "")
        if not digits:
            continue
        if max_digits is not None and len(digits) > max_digits:
            continue
        try:
            candidates.append((int(digits), token))
        except ValueError:
            continue
    return candidates


def extract_int_strict(text: str, *, max_digits: int = 7) -> Optional[int]:
    """Extract an integer only when OCR produced one plausible number token."""
    candidates = numeric_candidates(text, max_digits=max_digits)
    if len(candidates) != 1:
        return None
    return candidates[0][0]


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
        self._num_cache: Dict[Tuple[str, int, str, str], Tuple[Optional[int], str]] = {}
        self._counts: Dict[str, int] = {
            "image_to_data": 0,
            "image_to_string": 0,
            "targeted_numeric_ocr": 0,
        }

    def call_counts(self) -> Dict[str, int]:
        return dict(self._counts)

    def text(self, img: np.ndarray, psm: int = 6, allow: Optional[str] = None) -> str:
        key = (_hash_img(img), psm, allow)
        if key in self._text_cache:
            return self._text_cache[key]
        self._counts["image_to_string"] += 1
        out = _image_to_string(img, psm=psm, allow=allow)
        self._text_cache[key] = out
        return out

    def data(
        self, img: np.ndarray, psm: int = 6, allow: Optional[str] = None
    ) -> Dict[str, List]:
        key = (_hash_img(img), psm, allow)
        if key in self._data_cache:
            return self._data_cache[key]
        self._counts["image_to_data"] += 1
        out = _image_to_data(img, psm=psm, allow=allow)
        self._data_cache[key] = out
        return out

    def numeric_words(
        self,
        img: np.ndarray,
        psm: int = 7,
        allow_digits: str = "0123456789,",
    ) -> List[NumericOcrWord]:
        data = self.data(img, psm=psm, allow=allow_digits)
        words: List[NumericOcrWord] = []
        for idx, text in enumerate(data.get("text", [])):
            raw = (text or "").strip()
            if not raw:
                continue
            try:
                conf = float(data.get("conf", [])[idx])
            except (ValueError, TypeError, IndexError):
                conf = -1.0
            if conf < 0:
                continue
            words.append(NumericOcrWord(raw, conf))
        return words

    def targeted_numeric_words(
        self,
        img: np.ndarray,
        psm: int = 7,
        allow_digits: str = "0123456789,",
    ) -> List[NumericOcrWord]:
        self._counts["targeted_numeric_ocr"] += 1
        return self.numeric_words(img, psm=psm, allow_digits=allow_digits)

    def text_num(
        self,
        cell: np.ndarray,
        allow_digits: str = "0123456789",
        psm: int = 7,
        high_res: bool = False,
    ) -> Tuple[Optional[int], str]:
        key = (_hash_img(cell), psm, allow_digits, str(high_res))
        if key in self._num_cache:
            return self._num_cache[key]
        self._counts["targeted_numeric_ocr"] += 1

        trials: List[Tuple[str, List[NumericOcrWord]]] = []

        trials.append(("cell", self.numeric_words(cell, psm=psm, allow_digits=allow_digits)))
        up = cv2.resize(cell, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
        norm = cv2.normalize(gray, None, 0, 255, cv2.NORM_MINMAX)
        norm_bgr = cv2.cvtColor(norm, cv2.COLOR_GRAY2BGR)
        trials.append(
            ("norm2", self.numeric_words(norm_bgr, psm=psm, allow_digits=allow_digits))
        )
        if high_res:
            up3 = cv2.resize(cell, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
            gray3 = cv2.cvtColor(up3, cv2.COLOR_BGR2GRAY)
            norm3 = cv2.normalize(gray3, None, 0, 255, cv2.NORM_MINMAX)
            trials.append(
                (
                    "norm3",
                    self.numeric_words(
                        cv2.cvtColor(norm3, cv2.COLOR_GRAY2BGR),
                        psm=psm,
                        allow_digits=allow_digits,
                    ),
                )
            )
        clean_candidates: List[Tuple[int, str, float, int, int, int]] = []
        fallback_candidates: List[Tuple[int, str, float, int, int, int]] = []
        for source_idx, (_, words) in enumerate(trials):
            txt = " ".join(word.text for word in words)
            conf = max((word.confidence for word in words), default=-1.0)
            candidates = numeric_candidates(txt, max_digits=7)
            if len(candidates) == 1:
                val, token = candidates[0]
                digit_len = len(token.replace(",", ""))
                clean_candidates.append(
                    (val, txt, conf, comma_consistency_score(token), digit_len, source_idx)
                )
            elif candidates:
                for val, token in candidates:
                    digit_len = len(token.replace(",", ""))
                    fallback_candidates.append(
                        (
                            val,
                            txt,
                            conf,
                            comma_consistency_score(token),
                            digit_len,
                            source_idx,
                        )
                    )

        best_val, best_txt = None, ""
        if clean_candidates:
            clean_candidates.sort(key=lambda t: (t[3], t[2], t[4], t[5]), reverse=True)
            best_val, best_txt = clean_candidates[0][0], clean_candidates[0][1]
        elif fallback_candidates:
            fallback_candidates.sort(key=lambda t: (t[3], t[2], t[4], t[5]), reverse=True)
            best_val, best_txt = fallback_candidates[0][0], fallback_candidates[0][1]
        self._num_cache[key] = (best_val, best_txt)
        return best_val, best_txt


def _get_default_engine() -> OcrEngine:
    global _DEFAULT_ENGINE
    if _DEFAULT_ENGINE is None:
        _DEFAULT_ENGINE = OcrEngine()
    return _DEFAULT_ENGINE


def comma_consistency_score(token: str) -> int:
    digits = token.replace(",", "")
    if "," in token:
        return 2 if re.fullmatch(r"\d{1,3}(,\d{3})+", token) else 0
    return 1 if len(digits) <= 3 else 0
