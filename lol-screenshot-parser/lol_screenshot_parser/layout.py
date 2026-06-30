import difflib
import re
from collections import defaultdict
from pathlib import Path
from typing import DefaultDict, Dict, List, Optional, Tuple

import cv2
import numpy as np

from .exceptions import OcrError
from .ocr_utils import ocr_data


class Debugger:
    def __init__(
        self,
        img: np.ndarray,
        out_dir: str,
        name: str,
        enabled: bool = False,
        dump_crops: bool = False,
        ocr_boxes: bool = False,
        max_crops_per_section: int = 120,
    ):
        self.enabled = enabled
        self.dump_crops = dump_crops
        self.ocr_boxes = ocr_boxes
        self.h, self.w = img.shape[:2]
        self.base = img.copy()
        self.canvas = img.copy()
        self.root = Path(out_dir)
        self.name = name
        self.max_crops_per_section = max_crops_per_section
        self._crop_counts: Dict[str, int] = {}
        if self.enabled:
            (self.root / name).mkdir(parents=True, exist_ok=True)

    def _pt(self, x: float, y: float):
        return int(self.w * x), int(self.h * y)

    def rect_pct(
        self,
        y1: float,
        y2: float,
        x1: float,
        x2: float,
        label: str,
        color=(0, 255, 255),
        thickness=2,
    ):
        if not self.enabled:
            return
        x1i, y1i = self._pt(x1, y1)
        x2i, y2i = self._pt(x2, y2)
        cv2.rectangle(self.canvas, (x1i, y1i), (x2i, y2i), color, thickness)
        cv2.putText(
            self.canvas,
            label,
            (x1i + 4, max(y1i + 16, 16)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            color,
            1,
            cv2.LINE_AA,
        )

    def rect_abs(
        self,
        top: int,
        left: int,
        bottom: int,
        right: int,
        label: str,
        color=(0, 255, 0),
        thickness=1,
    ):
        if not self.enabled:
            return
        cv2.rectangle(self.canvas, (left, top), (right, bottom), color, thickness)
        if label:
            cv2.putText(
                self.canvas,
                label,
                (left + 2, top + 14),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                color,
                1,
                cv2.LINE_AA,
            )

    def draw_cols(
        self, y1_abs: int, y2_abs: int, rects: list, row_label: str, color=(255, 0, 0)
    ):
        if not self.enabled:
            return
        self.rect_abs(
            y1_abs,
            int(self.w * 0.24),
            y2_abs,
            int(self.w * 0.985),
            row_label,
            color=(0, 128, 255),
        )
        for i, (top, left, bottom, right) in enumerate(rects):
            self.rect_abs(
                top, left, bottom, right, f"{row_label}[{i}]", color=color, thickness=1
            )

    def save_annotated(self, suffix: str = "annotated"):
        if not self.enabled:
            return
        out = self.root / self.name / f"{self.name}_{suffix}.png"
        cv2.imwrite(str(out), self.canvas)

    def save_crop(
        self, img: np.ndarray, section: str, row: str, col_idx: int, text: str = None
    ):
        if not (self.enabled and self.dump_crops):
            return
        key = f"{section}:{row}"
        cnt = self._crop_counts.get(key, 0)
        if cnt >= self.max_crops_per_section:
            return
        self._crop_counts[key] = cnt + 1
        d = self.root / self.name / section / row
        d.mkdir(parents=True, exist_ok=True)
        p = d / f"c{col_idx:02d}.png"
        cv2.imwrite(str(p), img)
        if text is not None:
            with open(d / f"c{col_idx:02d}.txt", "w", encoding="utf-8") as f:
                f.write(text)

    def overlay_ocr_boxes(self, img: np.ndarray, label: str = "ocr"):
        if not (self.enabled and self.ocr_boxes):
            return
        try:
            data = ocr_data(img)
        except OcrError:
            return
        n = len(data.get("level", []))
        for i in range(n):
            conf_raw = data.get("conf", [""] * n)[i]
            try:
                conf = float(conf_raw)
            except (ValueError, TypeError):
                conf = -1.0
            if conf < 0:
                continue
            x = int(data.get("left", [0] * n)[i])
            y = int(data.get("top", [0] * n)[i])
            w = int(data.get("width", [0] * n)[i])
            h = int(data.get("height", [0] * n)[i])
            cv2.rectangle(self.canvas, (x, y), (x + w, y + h), (0, 0, 255), 1)
        cv2.putText(
            self.canvas,
            f"[{label}] boxes",
            (10, self.h - 10),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (0, 0, 255),
            1,
            cv2.LINE_AA,
        )


def crop(img: np.ndarray, top: int, left: int, bottom: int, right: int) -> np.ndarray:
    return img[top:bottom, left:right]


def band(
    img: np.ndarray, y1: float, y2: float, x1: float = 0.0, x2: float = 1.0
) -> np.ndarray:
    h, w = img.shape[:2]
    return img[int(h * y1) : int(h * y2), int(w * x1) : int(w * x2)]


def norm_text(s: str) -> str:
    s = s.lower()
    s = re.sub(r"[^a-z0-9\s/_+-]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def best_line_match(
    query: str, lines: List[Tuple[str, Tuple[int, int, int, int]]], cutoff: float = 0.78
) -> Optional[Tuple[str, Tuple[int, int, int, int], float]]:
    qn = norm_text(query)
    best = None
    best_score = 0.0
    for text, bbox in lines:
        score = difflib.SequenceMatcher(None, qn, norm_text(text)).ratio()
        if score > best_score:
            best = (text, bbox, score)
            best_score = score
    if best and best[2] >= cutoff:
        return best
    return None


def ocr_lines_from_region(
    img: np.ndarray, x1_pct=0.0, x2_pct=1.0, y1_pct=0.0, y2_pct=1.0, psm=6
) -> List[Tuple[str, Tuple[int, int, int, int]]]:
    h, w = img.shape[:2]
    x1, x2 = int(w * x1_pct), int(w * x2_pct)
    y1, y2 = int(h * y1_pct), int(h * y2_pct)
    roi = img[y1:y2, x1:x2]
    data = ocr_data(roi, psm=psm)
    key_fields = ["page_num", "block_num", "par_num", "line_num"]
    grouped: DefaultDict[Tuple[int, int, int, int], List[int]] = defaultdict(list)
    n = len(data["level"])
    for i in range(n):
        try:
            conf = float(data["conf"][i])
        except (ValueError, TypeError):
            conf = -1.0
        if conf < 0:
            continue
        key = tuple(int(data[k][i]) for k in key_fields)
        grouped[key].append(i)
    lines = []
    for _, idxs in grouped.items():
        xs = [int(data["left"][i]) for i in idxs]
        ys = [int(data["top"][i]) for i in idxs]
        ws = [int(data["width"][i]) for i in idxs]
        hs = [int(data["height"][i]) for i in idxs]
        words = [data["text"][i] for i in idxs if data["text"][i].strip()]
        if not words:
            continue
        left = min(xs) + x1
        top = min(ys) + y1
        right = max(xs[i] + ws[i] for i in range(len(xs))) + x1
        bottom = max(ys[i] + hs[i] for i in range(len(ys))) + y1
        lines.append((" ".join(words), (top, left, bottom, right)))
    return lines


def ocr_lines_from_left_gutter(
    img: np.ndarray, x1_pct=0.02, x2_pct=0.24, y1_pct=0.18, y2_pct=0.95, psm=6
) -> List[Tuple[str, Tuple[int, int, int, int]]]:
    return ocr_lines_from_region(img, x1_pct, x2_pct, y1_pct, y2_pct, psm)


def detect_portrait_centers(
    img: np.ndarray, tries: List[Tuple[float, float, float, float]] = None
) -> Optional[List[int]]:
    """Detect 10 champion portrait x-centers near the top of stats pages."""
    h, w = img.shape[:2]
    if tries is None:
        tries = [
            (0.20, 0.34, 0.22, 0.98),
            (0.16, 0.36, 0.20, 0.98),
            (0.22, 0.38, 0.22, 0.98),
        ]
    candidates = []
    color_candidate = _detect_portrait_centers_by_color(img, tries)
    if color_candidate:
        candidates.append(color_candidate)
    for y1p, y2p, x1p, x2p in tries:
        roi = band(img, y1p, y2p, x1p, x2p)
        gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        gray = cv2.medianBlur(gray, 5)
        minR = max(10, int(min(h, w) * 0.010))
        maxR = max(20, int(min(h, w) * 0.030))
        circles = cv2.HoughCircles(
            gray,
            cv2.HOUGH_GRADIENT,
            dp=1.2,
            minDist=int(w * 0.06),
            param1=80,
            param2=20,
            minRadius=minR,
            maxRadius=maxR,
        )
        if circles is None:
            continue
        circ = np.uint16(np.around(circles))[0]
        xs = sorted([int(x1p * w + c[0]) for c in circ])
        filtered = []
        for x in xs:
            if not filtered or abs(x - filtered[-1]) > int(w * 0.03):
                filtered.append(x)
        if len(filtered) >= 9:
            candidates.append(filtered)
    if not candidates:
        return None
    # choose candidate with spacing variance closest to uniform and count closest to 10
    best = None
    best_score = 1e9
    for xs in candidates:
        xs2 = xs[:]
        while len(xs2) > 10:
            diffs = [xs2[i + 1] - xs2[i] for i in range(len(xs2) - 1)]
            idx = int(np.argmin(diffs))
            xs2.pop(idx)
        if len(xs2) < 10:
            continue
        gaps = np.diff(xs2)
        score = abs(len(xs2) - 10) * 5 + np.var(gaps)
        if score < best_score:
            best_score = score
            best = xs2
    return best


def _detect_portrait_centers_by_color(
    img: np.ndarray, tries: List[Tuple[float, float, float, float]]
) -> Optional[List[int]]:
    """Find champion portrait centers from saturated circular UI elements."""
    h, w = img.shape[:2]
    candidates: List[List[int]] = []
    for y1p, y2p, x1p, x2p in tries:
        y1, y2 = int(h * y1p), int(h * y2p)
        x1, x2 = int(w * x1p), int(w * x2p)
        roi = img[y1:y2, x1:x2]
        if roi.size == 0:
            continue

        hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
        sat = hsv[:, :, 1]
        val = hsv[:, :, 2]
        mask = ((sat > 70) & (val > 55)).astype(np.uint8) * 255
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        xs: List[int] = []
        min_size = max(14, int(min(h, w) * 0.018))
        max_size = max(40, int(min(h, w) * 0.070))
        for cnt in contours:
            x, y, bw, bh = cv2.boundingRect(cnt)
            if bw < min_size or bh < min_size or bw > max_size or bh > max_size:
                continue
            ratio = bw / max(1, bh)
            if ratio < 0.65 or ratio > 1.45:
                continue
            area = cv2.contourArea(cnt)
            fill = area / max(1, bw * bh)
            if fill < 0.22:
                continue
            xs.append(x1 + x + bw // 2)

        merged = _merge_center_candidates(sorted(xs), min_gap=max(12, int(w * 0.035)))
        if len(merged) >= 9:
            candidates.append(merged)

    return _choose_center_candidate(candidates)


def _merge_center_candidates(xs: List[int], min_gap: int) -> List[int]:
    merged: List[int] = []
    bucket: List[int] = []
    for x in xs:
        if bucket and x - bucket[-1] > min_gap:
            merged.append(int(np.median(bucket)))
            bucket = [x]
        else:
            bucket.append(x)
    if bucket:
        merged.append(int(np.median(bucket)))
    return merged


def _choose_center_candidate(candidates: List[List[int]]) -> Optional[List[int]]:
    best = None
    best_score = float("inf")
    for xs in candidates:
        xs2 = sorted(xs)
        while len(xs2) > 10:
            diffs = [xs2[i + 1] - xs2[i] for i in range(len(xs2) - 1)]
            xs2.pop(int(np.argmin(diffs)))
        if len(xs2) < 10:
            continue
        gaps = np.diff(xs2)
        score = abs(len(xs2) - 10) * 10 + float(np.var(gaps))
        if score < best_score:
            best_score = score
            best = xs2
    return best


def rects_from_centers(
    y1_abs: int,
    y2_abs: int,
    centers: List[int],
    w: int,
    pad_px: int = None,
    wide_digits: bool = False,
) -> List[Tuple[int, int, int, int]]:
    """
    Build non-overlapping column ownership rects from portrait centers.

    Adjacent cell ownership must not overlap: OCR boxes near a boundary should
    belong to exactly one stat column. Padding is kept inside the midpoint
    boundaries so cell crops do not leak neighboring numbers.
    """
    if not centers:
        return []
    gaps = [centers[i + 1] - centers[i] for i in range(len(centers) - 1)]
    gap_med = np.median(gaps) if gaps else max(10, int(w * 0.05))
    if pad_px is None:
        pad_px = 0

    edges: List[int] = []
    first_gap = gaps[0] if gaps else gap_med
    edges.append(max(0, int(round(centers[0] - first_gap * 0.5))))
    for i in range(len(centers) - 1):
        edges.append(int(round((centers[i] + centers[i + 1]) / 2.0)))
    last_gap = gaps[-1] if gaps else gap_med
    edges.append(min(w, int(round(centers[-1] + last_gap * 0.5))))

    rects = []
    for i, cx in enumerate(centers):
        left_bound = edges[i]
        right_bound = edges[i + 1]
        left = max(left_bound, int(left_bound + pad_px))
        right = min(right_bound, int(right_bound - pad_px))
        if right <= left:
            half_width = max(4, int(gap_med * 0.45))
            left = max(left_bound, int(cx - half_width))
            right = min(right_bound, int(cx + half_width))
        if right <= left:
            left, right = left_bound, right_bound
        rects.append((y1_abs, left, y2_abs, right))
    return rects


def split_10_columns_fixed(
    h: int, w: int, y1_abs: int, y2_abs: int, x1: float = 0.24, x2: float = 0.985
) -> List[Tuple[int, int, int, int]]:
    L = int(w * x1)
    R = int(w * x2)
    cw = (R - L) // 10
    rects = []
    for i in range(10):
        left = L + i * cw
        right = L + (i + 1) * cw
        pad = max(6, int(w * 0.005))
        extra = pad * (2 if (i == 0 or i == 9) else 1)
        rects.append(
            (y1_abs, max(0, left - extra), min(h, y2_abs), min(w, right + extra))
        )
    return rects
