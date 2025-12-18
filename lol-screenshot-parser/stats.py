import re
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from layout import (
    Debugger,
    best_line_match,
    crop,
    detect_portrait_centers,
    ocr_lines_from_left_gutter,
    rects_from_centers,
    split_10_columns_fixed,
)
from models import STATS1_LABELS, STATS2_LABELS, STATS3_LABELS
from ocr_utils import OcrEngine, extract_int, ocr, ocr_num_best


class StatsPageReader:
    """Shared row parsing pipeline for all stats pages."""

    def __init__(
        self,
        img: np.ndarray,
        labels: Dict[str, List[str]],
        dbg: Optional[Debugger],
        ocr_eng: OcrEngine,
        is_stats1: bool = False,
        page_tag: str = "stats",
    ):
        self.img = img
        self.labels = labels
        self.dbg = dbg
        self.ocr_eng = ocr_eng
        self.is_stats1 = is_stats1
        self.page_tag = page_tag
        self.h, self.w = img.shape[:2]
        self.centers = detect_portrait_centers(img)
        self.gutter_lines = ocr_lines_from_left_gutter(img)
        self.bands = find_row_bands(img, labels, dbg, lines=self.gutter_lines)
        self._rects_cache: Dict[str, List[Tuple[int, int, int, int]]] = {}
        self._cells_cache: Dict[str, List[np.ndarray]] = {}
        self._texts_cache: Dict[str, List[str]] = {}

    def row_rects_and_cells(
        self, key: str
    ) -> Tuple[List[Tuple[int, int, int, int]], List[np.ndarray]]:
        if key in self._rects_cache:
            return self._rects_cache[key], self._cells_cache[key]
        band = self.bands.get(key)
        if not band:
            return [], []
        rects, cells = read_row_values(
            self.img, band, self.centers, self.dbg, key
        )
        self._rects_cache[key] = rects
        self._cells_cache[key] = cells
        return rects, cells

    def row_texts(
        self, key: str, psm: int = 6, allow: Optional[str] = None
    ) -> List[str]:
        if key in self._texts_cache:
            return self._texts_cache[key]
        rects, _ = self.row_rects_and_cells(key)
        if not rects:
            return []
        y1 = min(r[0] for r in rects)
        y2 = max(r[2] for r in rects)
        x1 = min(r[1] for r in rects)
        x2 = max(r[3] for r in rects)
        band_img = self.img[y1:y2, x1:x2]
        data = self.ocr_eng.data(band_img, psm=psm, allow=allow)
        per_rect = [""] * len(rects)
        n = len(data.get("text", []))
        for i in range(n):
            raw_txt = (data.get("text", [""] * n)[i] or "").strip()
            if not raw_txt:
                continue
            try:
                conf = float(data.get("conf", [""] * n)[i])
            except (ValueError, TypeError):
                conf = -1.0
            if conf < 0:
                continue
            lx = x1 + int(data.get("left", [0] * n)[i])
            rx = lx + int(data.get("width", [0] * n)[i])
            ty = y1 + int(data.get("top", [0] * n)[i])
            by = ty + int(data.get("height", [0] * n)[i])
            cx = (lx + rx) // 2
            cy = (ty + by) // 2
            for idx, (rt, rl, rb, rr) in enumerate(rects):
                if rl <= cx <= rr and rt <= cy <= rb:
                    per_rect[idx] = (
                        (per_rect[idx] + " " if per_rect[idx] else "") + raw_txt
                    )
                    break
        self._texts_cache[key] = per_rect
        return per_rect

    def parse_kda_row(self, key: str) -> List[Optional[str]]:
        rects, cells = self.row_rects_and_cells(key)
        if not rects:
            return [None] * 10
        texts = self.row_texts(key, psm=7, allow="0123456789/ ")
        kdas: List[Optional[str]] = []
        for idx, txt in enumerate(texts):
            m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", txt.replace("O", "0"))
            raw_used = txt
            if not m:
                raw2 = self.ocr_eng.text(cells[idx], psm=6, allow="0123456789/ ")
                m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw2.replace("O", "0"))
                raw_used = raw2
            ok = m.group(0).replace(" ", "") if m else None
            kdas.append(ok)
            if self.dbg:
                self.dbg.save_crop(cells[idx], "stats1", "kda_str", idx, text=raw_used)
        return kdas

    def parse_numeric_row(self, key: str) -> List[Optional[int]]:
        rects, cells = self.row_rects_and_cells(key)
        if not rects:
            return [None] * 10
        texts = self.row_texts(key, psm=6, allow="0123456789,")
        vals: List[Optional[int]] = []
        for idx, cell in enumerate(cells):
            val = extract_int(texts[idx])
            raw = texts[idx]
            if val is None:
                val, raw = self.ocr_eng.text_num(cell)
            vals.append(val)
            if self.dbg:
                self.dbg.save_crop(cell, self.page_tag, key, idx, text=raw)
        return vals


def find_row_bands(
    img: np.ndarray,
    label_synonyms: Dict[str, List[str]],
    dbg: Optional[Debugger] = None,
    band_half_px: int = None,
    lines: Optional[List[Tuple[str, Tuple[int, int, int, int]]]] = None,
) -> Dict[str, Tuple[int, int]]:
    h, w = img.shape[:2]
    if band_half_px is None:
        band_half_px = max(14, int(0.016 * h))  # thicker bands, better tolerance
    if lines is None:
        lines = ocr_lines_from_left_gutter(img)
    out: Dict[str, Tuple[int, int]] = {}
    raw_midlines: Dict[str, int] = {}

    for key, syns in label_synonyms.items():
        best: Optional[Tuple[str, Tuple[int, int, int, int], float]] = None
        for s in syns:
            cand = best_line_match(s, lines, cutoff=0.70 if len(s) < 10 else 0.78)
            if cand and (best is None or cand[2] > best[2]):
                best = cand
        if best:
            (top, left, bottom, right) = best[1]
            ymid = (top + bottom) // 2
            raw_midlines[key] = ymid
            topb = max(0, ymid - band_half_px)
            bott = min(h, ymid + band_half_px)
            out[key] = (topb, bott)
            if dbg and dbg.enabled:
                dbg.rect_abs(
                    topb,
                    int(w * 0.02),
                    bott,
                    int(w * 0.24),
                    f"row:{key}",
                    color=(0, 200, 255),
                )

    # Fallback: infer inhibitors row from towers row if missing
    if "inhibitors_destroyed" not in out and "towers_destroyed" in out:
        ttop, tbot = out["towers_destroyed"]
        row_h = tbot - ttop
        topb = min(h - 1, tbot + max(4, int(0.12 * row_h)))
        bott = min(h, topb + row_h)
        out["inhibitors_destroyed"] = (topb, bott)
        if dbg and dbg.enabled:
            dbg.rect_abs(
                topb,
                int(w * 0.02),
                bott,
                int(w * 0.24),
                "row:inhibitors_fallback",
                color=(0, 160, 255),
            )

    # Ensure bands don't overlap excessively (push down if needed)
    # Sort by top
    items = sorted(out.items(), key=lambda kv: kv[1][0])
    fixed: Dict[str, Tuple[int, int]] = {}
    last_bottom = -1
    min_gap = max(2, int(0.005 * h))
    for key, (topb, bott) in items:
        if topb <= last_bottom + min_gap:
            delta = last_bottom + min_gap - topb
            topb += delta
            bott = min(h, bott + delta)
        fixed[key] = (topb, bott)
        last_bottom = bott
    return fixed


def read_row_values(
    img: np.ndarray,
    yband: Tuple[int, int],
    centers: Optional[List[int]],
    dbg: Optional[Debugger],
    row_label: str,
) -> Tuple[List[Tuple[int, int, int, int]], List[np.ndarray]]:
    h, w = img.shape[:2]
    top, bot = yband
    # Y padding to avoid clipping lower/upper digit strokes
    ypad = max(3, int(0.004 * h))
    top = max(0, top - ypad)
    bot = min(h, bot + ypad)
    if centers and len(centers) == 10:
        rects = rects_from_centers(top, bot, centers, w, wide_digits=True)
    else:
        rects = split_10_columns_fixed(h, w, top, bot)
    if dbg and dbg.enabled:
        dbg.draw_cols(top, bot, rects, f"row:{row_label}")
    return rects, [crop(img, *r) for r in rects]


def parse_stats_generic(
    img: np.ndarray,
    labels: Dict[str, List[str]],
    is_stats1=False,
    dbg: Optional[Debugger] = None,
    page_tag: str = "stats",
    ocr_eng: Optional[OcrEngine] = None,
) -> Dict[str, Any]:
    if ocr_eng is None:
        ocr_eng = OcrEngine()
    reader = StatsPageReader(img, labels, dbg, ocr_eng, is_stats1=is_stats1, page_tag=page_tag)
    out: Dict[str, Any] = {}
    for key in labels.keys():
        if key not in reader.bands:
            out["kda_str_str" if (is_stats1 and key == "kda_str") else key] = [None] * 10
            continue
        if is_stats1 and key == "kda_str":
            out["kda_str_str"] = reader.parse_kda_row(key)
        else:
            out[key] = reader.parse_numeric_row(key)
    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, page_tag)
    if dbg and dbg.enabled:
        dbg.save_annotated(page_tag)
    return out


def parse_stats1(
    img: np.ndarray, dbg: Optional[Debugger] = None, ocr_eng: Optional[OcrEngine] = None
) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS1_LABELS, is_stats1=True, dbg=dbg, page_tag="stats1", ocr_eng=ocr_eng
    )
    return {"stats1": inner}


def parse_stats2(
    img: np.ndarray, dbg: Optional[Debugger] = None, ocr_eng: Optional[OcrEngine] = None
) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS2_LABELS, is_stats1=False, dbg=dbg, page_tag="stats2", ocr_eng=ocr_eng
    )
    return {"stats2": inner}


def parse_stats3(
    img: np.ndarray, dbg: Optional[Debugger] = None, ocr_eng: Optional[OcrEngine] = None
) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS3_LABELS, is_stats1=False, dbg=dbg, page_tag="stats3", ocr_eng=ocr_eng
    )
    return {"stats3": inner}
