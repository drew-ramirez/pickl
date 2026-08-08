import re
from collections import Counter
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from .layout import (
    Debugger,
    best_line_match,
    crop,
    detect_portrait_centers,
    ocr_lines_from_left_gutter,
    rects_from_centers,
    split_10_columns_fixed,
)
from .models import STATS1_LABELS, STATS2_LABELS, STATS3_LABELS
from .ocr_utils import OcrEngine, comma_consistency_score, numeric_candidates


CellRect = Tuple[int, int, int, int]


@dataclass(frozen=True)
class StatsTableGrid:
    page_tag: str
    row_bands: Dict[str, Tuple[int, int]]
    row_rects: Dict[str, List[CellRect]]
    column_rects: List[Tuple[int, int]]

    def cell_for_box(self, box: CellRect) -> Optional[Tuple[str, int]]:
        best: Optional[Tuple[str, int, int]] = None
        second_area = 0
        for row_key, rects in self.row_rects.items():
            idx = assign_ocr_box_to_rect(rects, box)
            if idx is None:
                continue
            area = overlap_area(rects[idx], box)
            if best is None or area > best[2]:
                if best is not None:
                    second_area = max(second_area, best[2])
                best = (row_key, idx, area)
            else:
                second_area = max(second_area, area)
        if best is None:
            return None
        if second_area > best[2] * 0.30:
            return None
        return best[0], best[1]


@dataclass(frozen=True)
class OcrCandidate:
    value: int
    raw_text: str
    confidence: float
    source: str
    row: str
    column: int
    psm: int
    preprocess: str

    @property
    def comma_score(self) -> int:
        best = 0
        for _, token in numeric_candidates(self.raw_text):
            if token.replace(",", "") == str(self.value):
                best = max(best, comma_consistency_score(token))
        return best


@dataclass(frozen=True)
class CellReadResult:
    value: Optional[int]
    candidates: List[OcrCandidate]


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
        self._grid_cache: Optional[StatsTableGrid] = None
        self._page_candidate_cache: Optional[Dict[Tuple[str, int], List[OcrCandidate]]] = None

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
            idx = assign_ocr_box_to_rect(rects, (ty, lx, by, rx))
            if idx is not None:
                per_rect[idx] = (
                    (per_rect[idx] + " " if per_rect[idx] else "") + raw_txt
                )
        self._texts_cache[key] = per_rect
        return per_rect

    def parse_kda_row(self, key: str) -> List[Optional[str]]:
        rects, cells = self.row_rects_and_cells(key)
        if not rects:
            return [None] * 10
        kdas: List[Optional[str]] = []
        for idx, cell in enumerate(cells):
            ok, raw_used = self.ocr_kda_cell(cell)
            kdas.append(ok)
            if self.dbg:
                self.dbg.save_crop(cells[idx], "stats1", "kda_str", idx, text=raw_used)
        return kdas

    def ocr_kda_cell(self, cell: np.ndarray) -> Tuple[Optional[str], str]:
        trials = [cell]
        for scale in (2, 3):
            up = cv2.resize(cell, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
            trials.append(up)
            gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
            _, thr = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
            trials.append(cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR))
        candidates: Dict[str, Tuple[int, int, str]] = {}
        last_raw = ""
        for trial in trials:
            for psm in (7, 6):
                raw = self.ocr_eng.text(trial, psm=psm, allow="0123456789/ ")
                last_raw = raw
                for kda in extract_kda_candidates(raw):
                    parts = [int(part) for part in kda.split("/")]
                    if any(part > 60 for part in parts):
                        continue
                    penalty = sum(1 for part in parts if part > 30)
                    count, old_penalty, old_raw = candidates.get(kda, (0, penalty, raw))
                    candidates[kda] = (count + 1, min(old_penalty, penalty), old_raw)
        if not candidates:
            return None, last_raw
        best = sorted(
            candidates.items(),
            key=lambda item: (
                item[1][0],
                -item[1][1],
                -len(item[0].replace("/", "")),
            ),
            reverse=True,
        )[0]
        return best[0], best[1][2]

    def parse_numeric_row(self, key: str) -> List[Optional[int]]:
        rects, cells = self.row_rects_and_cells(key)
        if not rects:
            return [None] * 10
        vals: List[Optional[int]] = []
        for idx, cell in enumerate(cells):
            result = self.read_numeric_cell(key, idx, cell)
            if result.value is None and not result.candidates and blank_means_zero(key):
                vals.append(0)
                if self.dbg:
                    self.dbg.save_crop(cell, self.page_tag, key, idx, text="")
                continue
            vals.append(result.value)
            if self.dbg:
                self.dbg.save_crop(
                    cell,
                    self.page_tag,
                    key,
                    idx,
                    text=format_candidate_trace(result),
                )
        return vals

    def read_numeric_cell(self, key: str, idx: int, cell: np.ndarray) -> CellReadResult:
        candidates = list(self.page_candidates().get((key, idx), []))
        if should_verify_cell_ocr(key, candidates):
            candidates.extend(self.targeted_cell_candidates(key, idx, cell))
        chosen = choose_numeric_candidate(candidates, key)
        return CellReadResult(chosen.value if chosen else None, candidates)

    def table_grid(self) -> StatsTableGrid:
        if self._grid_cache is not None:
            return self._grid_cache
        row_rects: Dict[str, List[CellRect]] = {}
        for key in self.labels:
            rects, _ = self.row_rects_and_cells(key)
            if rects:
                row_rects[key] = rects
        columns: List[Tuple[int, int]] = []
        if row_rects:
            first_row = next(iter(row_rects.values()))
            columns = [(left, right) for _, left, _, right in first_row]
        self._grid_cache = StatsTableGrid(
            page_tag=self.page_tag,
            row_bands=self.bands,
            row_rects=row_rects,
            column_rects=columns,
        )
        return self._grid_cache

    def page_candidates(self) -> Dict[Tuple[str, int], List[OcrCandidate]]:
        if self._page_candidate_cache is not None:
            return self._page_candidate_cache
        grid = self.table_grid()
        out: Dict[Tuple[str, int], List[OcrCandidate]] = {}
        all_rects = [rect for rects in grid.row_rects.values() for rect in rects]
        if not all_rects:
            self._page_candidate_cache = out
            return out
        top = max(0, min(r[0] for r in all_rects) - 2)
        left = max(0, min(r[1] for r in all_rects) - 2)
        bottom = min(self.h, max(r[2] for r in all_rects) + 2)
        right = min(self.w, max(r[3] for r in all_rects) + 2)
        data = self.ocr_eng.data(
            self.img[top:bottom, left:right],
            psm=6,
            allow="0123456789,",
        )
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
            box = (
                top + int(data.get("top", [0] * n)[i]),
                left + int(data.get("left", [0] * n)[i]),
                top + int(data.get("top", [0] * n)[i]) + int(data.get("height", [0] * n)[i]),
                left + int(data.get("left", [0] * n)[i]) + int(data.get("width", [0] * n)[i]),
            )
            cell_key = grid.cell_for_box(box)
            if cell_key is None:
                continue
            row_key, column = cell_key
            for value, token in numeric_candidates(
                raw_txt, max_digits=max_digits_for_row(row_key)
            ):
                out.setdefault((row_key, column), []).append(
                    OcrCandidate(
                        value=value,
                        raw_text=token,
                        confidence=conf,
                        source="page",
                        row=row_key,
                        column=column,
                        psm=6,
                        preprocess="none",
                    )
                )
        self._page_candidate_cache = out
        return out

    def targeted_cell_candidates(
        self, key: str, idx: int, cell: np.ndarray
    ) -> List[OcrCandidate]:
        candidates: List[OcrCandidate] = []
        fallback_images = [("none", cell), ("norm2", preprocess_numeric_cell(cell))]
        if key == "wards_placed":
            fallback_images.append(("sharp3", preprocess_numeric_cell(cell, high_res=True)))
        for preprocess, image in fallback_images:
            for word in self.ocr_eng.targeted_numeric_words(
                image,
                psm=7,
                allow_digits="0123456789,",
            ):
                for value, token in numeric_candidates(
                    word.text, max_digits=max_digits_for_row(key)
                ):
                    candidates.append(
                        OcrCandidate(
                            value=value,
                            raw_text=token,
                            confidence=word.confidence,
                            source="cell",
                            row=key,
                            column=idx,
                            psm=7,
                            preprocess=preprocess,
                        )
                    )
        return candidates

    def parse_marker_row(self, key: str) -> List[bool]:
        rects, cells = self.row_rects_and_cells(key)
        if not rects:
            return [False] * 10
        vals: List[bool] = []
        for idx, cell in enumerate(cells):
            marked = is_filled_marker(cell)
            vals.append(marked)
            if self.dbg:
                self.dbg.save_crop(cell, self.page_tag, key, idx, text=str(marked))
        return vals


def assign_ocr_box_to_rect(
    rects: List[Tuple[int, int, int, int]], box: Tuple[int, int, int, int]
) -> Optional[int]:
    """Assign an OCR bbox to one cell, rejecting boxes that span cells."""
    top, left, bottom, right = box
    box_w = max(1, right - left)
    box_h = max(1, bottom - top)
    overlaps: List[Tuple[int, int, int, int, int, int]] = []
    for idx, (rt, rl, rb, rr) in enumerate(rects):
        x_overlap = max(0, min(right, rr) - max(left, rl))
        y_overlap = max(0, min(bottom, rb) - max(top, rt))
        if x_overlap and y_overlap:
            overlaps.append((idx, x_overlap * y_overlap, rr - rl, rb - rt, x_overlap, y_overlap))
    if not overlaps:
        return None
    overlaps.sort(key=lambda item: item[1], reverse=True)
    best_idx, best_area, best_width, best_height, best_x_overlap, best_y_overlap = overlaps[0]
    second_area = overlaps[1][1] if len(overlaps) > 1 else 0
    if best_area / float(box_w * box_h) < 0.35:
        return None
    if best_x_overlap < min(box_w, best_width) * 0.50:
        return None
    if best_y_overlap < min(box_h, best_height) * 0.45:
        return None
    if box_w > best_width * 1.18:
        return None
    if second_area > best_area * 0.30:
        return None
    return best_idx


def overlap_area(rect: CellRect, box: CellRect) -> int:
    top, left, bottom, right = box
    rt, rl, rb, rr = rect
    return max(0, min(right, rr) - max(left, rl)) * max(0, min(bottom, rb) - max(top, rt))


def extract_kda(text: str) -> Optional[str]:
    if not text:
        return None
    cleaned = re.sub(r"\s*/\s*", "/", text.replace("O", "0"))
    matches = re.findall(r"(?<!\d)\d{1,2}/\d{1,2}/\d{1,2}(?!\d)", cleaned)
    if len(matches) != 1:
        return None
    return matches[0]


def extract_kda_candidates(text: str) -> List[str]:
    if not text:
        return []
    cleaned = re.sub(r"\s*/\s*", "/", text.replace("O", "0"))
    return re.findall(r"(?<!\d)\d{1,2}/\d{1,2}/\d{1,2}(?!\d)", cleaned)


def max_digits_for_row(key: str) -> int:
    if key in {
        "largest_spree",
        "largest_multi",
        "cc_score",
        "vision_score",
        "wards_placed",
        "wards_destroyed",
        "control_wards_purchased",
        "minions_killed",
        "neutral_minions_killed",
        "neutral_minions_killed_in_team_jungle",
        "neutral_minions_killed_in_enemy_jungle",
        "towers_destroyed",
        "inhibitors_destroyed",
    }:
        return 3
    return 7


def should_verify_cell_ocr(key: str, candidates: List[OcrCandidate]) -> bool:
    if not candidates:
        return key == "largest_spree" or not blank_means_zero(key)
    chosen = choose_numeric_candidate(candidates, key)
    if chosen is None:
        return True
    values = {candidate.value for candidate in candidates}
    if len(values) > 1:
        return True
    if key == "true_damage_taken":
        return True
    if key == "cc_score":
        return chosen.confidence < 90 or chosen.value < 10
    if key in {"vision_score", "wards_placed", "control_wards_purchased"}:
        return chosen.value < 10 and chosen.confidence < 90
    if key == "neutral_minions_killed":
        return chosen.value < 10 and chosen.confidence < 96
    if chosen.value >= 1000 and chosen.comma_score < 2:
        return True
    if chosen.confidence < 90 and key in high_variance_numeric_rows():
        return True
    return False


def high_variance_numeric_rows() -> set[str]:
    return {
        "tdtc",
        "phys_to_champ",
        "magic_to_champ",
        "true_to_champ",
        "total_dealt",
        "phys_dealt",
        "magic_dealt",
        "true_dealt",
        "largest_critical_strike",
        "damage_healed",
        "damage_taken",
        "physical_damage_taken",
        "magic_damage_taken",
        "true_damage_taken",
        "self_mitigated_damage",
        "total_damage_to_turrets",
        "total_damage_to_objectives",
        "gold_earned",
        "gold_spent",
        "minions_killed",
        "neutral_minions_killed",
    }


def choose_numeric_candidate(
    candidates: List[OcrCandidate], key: str
) -> Optional[OcrCandidate]:
    max_value = max_value_for_row(key)
    valid = [
        candidate
        for candidate in candidates
        if max_value is None or candidate.value <= max_value
    ]
    if not valid:
        return None
    value_support = Counter(candidate.value for candidate in valid)
    return sorted(
        valid,
        key=lambda candidate: candidate_sort_key_for_row(
            candidate, key, value_support=value_support[candidate.value]
        ),
        reverse=True,
    )[0]


def candidate_sort_key(
    candidate: OcrCandidate, *, value_support: int = 1
) -> Tuple[int, int, int, int, float, int]:
    return candidate_sort_key_for_row(
        candidate, candidate.row, value_support=value_support
    )


def candidate_sort_key_for_row(
    candidate: OcrCandidate, key: str, *, value_support: int = 1
) -> Tuple[int, int, int, int, float, int]:
    prefer_original = (
        candidate.source == "cell"
        and candidate.preprocess == "none"
        and (
            (
                key in {"magic_dealt", "self_mitigated_damage"}
                and (candidate.confidence >= 75 or value_support >= 2)
            )
            or (key == "damage_healed" and candidate.confidence >= 75)
            or (key == "magic_damage_taken" and candidate.confidence >= 75)
        )
    )
    return (
        int(prefer_original),
        candidate.comma_score,
        int(
            key == "true_damage_taken"
            and candidate.source == "cell"
            and candidate.preprocess != "none"
        ),
        int(candidate.confidence >= 90),
        candidate.confidence,
        int(candidate.preprocess != "none"),
    )


def preprocess_numeric_cell(cell: np.ndarray, *, high_res: bool = False) -> np.ndarray:
    scale = 3 if high_res else 2
    up = cv2.resize(cell, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    if high_res:
        blur = cv2.GaussianBlur(up, (0, 0), 1.0)
        return cv2.addWeighted(up, 1.6, blur, -0.6, 0)
    gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
    norm = cv2.normalize(gray, None, 0, 255, cv2.NORM_MINMAX)
    return cv2.cvtColor(norm, cv2.COLOR_GRAY2BGR)


def format_candidate_trace(result: CellReadResult) -> str:
    if not result.candidates:
        return ""
    value_support = Counter(candidate.value for candidate in result.candidates)
    parts = []
    for candidate in sorted(
        result.candidates,
        key=lambda item: candidate_sort_key(
            item, value_support=value_support[item.value]
        ),
        reverse=True,
    ):
        marker = "*" if candidate.value == result.value else ""
        parts.append(
            f"{marker}{candidate.value}:{candidate.source}/{candidate.preprocess}"
            f"/psm{candidate.psm}/conf{candidate.confidence:.0f}/raw={candidate.raw_text}"
        )
    return " | ".join(parts)


def blank_means_zero(key: str) -> bool:
    return key in {
        "largest_spree",
        "control_wards_purchased",
        "neutral_minions_killed_in_team_jungle",
        "neutral_minions_killed_in_enemy_jungle",
    }


def max_value_for_row(key: str) -> Optional[int]:
    return {
        "towers_destroyed": 5,
        "inhibitors_destroyed": 3,
    }.get(key)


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

    sorted_keys = sorted(raw_midlines, key=raw_midlines.get)
    for idx, key in enumerate(sorted_keys):
        ymid = raw_midlines[key]
        prev_gap = ymid - raw_midlines[sorted_keys[idx - 1]] if idx > 0 else None
        next_gap = (
            raw_midlines[sorted_keys[idx + 1]] - ymid
            if idx < len(sorted_keys) - 1
            else None
        )
        neighbor_gaps = [gap for gap in (prev_gap, next_gap) if gap is not None]
        min_neighbor_gap = min(neighbor_gaps) if neighbor_gaps else band_half_px * 2
        local_half = min(band_half_px, max(8, min_neighbor_gap // 2 - 2))
        topb = max(0, ymid - local_half)
        bott = min(h, ymid + local_half)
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

    if "largest_critical_strike" not in out and "true_dealt" in out:
        prev_top, prev_bot = out["magic_dealt"] if "magic_dealt" in out else out["true_dealt"]
        true_top, true_bot = out["true_dealt"]
        prev_mid = (prev_top + prev_bot) // 2
        true_mid = (true_top + true_bot) // 2
        row_gap = max(true_bot - true_top, true_mid - prev_mid)
        ymid = true_mid + row_gap
        row_h = true_bot - true_top
        topb = max(0, ymid - row_h // 2)
        bott = min(h, topb + row_h)
        out["largest_critical_strike"] = (topb, bott)
        if dbg and dbg.enabled:
            dbg.rect_abs(
                topb,
                int(w * 0.02),
                bott,
                int(w * 0.24),
                "row:largest_critical_strike_fallback",
                color=(0, 160, 255),
            )

    return out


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


def is_filled_marker(cell: np.ndarray) -> bool:
    """Detect the filled dot used by binary stat rows such as First Blood."""
    if cell.size == 0:
        return False
    gray = cv2.cvtColor(cell, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape[:2]
    y1, y2 = int(h * 0.25), int(h * 0.75)
    x1, x2 = int(w * 0.25), int(w * 0.75)
    roi = gray[y1:y2, x1:x2]
    if roi.size == 0:
        return False
    blur = cv2.GaussianBlur(roi, (3, 3), 0)
    bright = blur > 185
    very_bright = blur > 220
    bright_ratio = float(np.count_nonzero(bright)) / bright.size
    very_bright_ratio = float(np.count_nonzero(very_bright)) / bright.size
    return very_bright_ratio > 0.004 and bright_ratio > 0.018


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
        elif is_stats1 and key == "first_blood":
            out[key] = reader.parse_marker_row(key)
        else:
            out[key] = reader.parse_numeric_row(key)
    out["_diagnostics"] = {
        "column_geometry": "portrait_anchors"
        if reader.centers and len(reader.centers) == 10
        else "fixed_fallback",
        "portrait_anchor_count": len(reader.centers or []),
        "detected_row_count": len(reader.bands),
        "expected_row_count": len(labels),
        "missing_row_labels": sorted(set(labels) - set(reader.bands)),
    }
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
