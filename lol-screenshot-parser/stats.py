import re
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from layout import (
    Debugger,
    detect_portrait_centers,
    ocr_lines_from_left_gutter,
    best_line_match,
    rects_from_centers,
    split_10_columns_fixed,
    crop,
)
from ocr_utils import ocr, ocr_num_best

STATS1_LABELS = {
    "kda_str": ["kda"],
    "largest_spree": ["largest killing spree", "largest spree", "killing spree"],
    "largest_multi": ["largest multi kill", "largest multikill", "multi kill"],
    "cc_score": ["crowd control score", "cc score", "crowd control"],
    "tdtc": [
        "total damage to champions",
        "damage to champions total",
        "total to champions",
    ],
    "phys_to_champ": [
        "physical damage dealt to champions",
        "physical to champions",
        "physical dmg to champions",
    ],
    "magic_to_champ": [
        "magic damage dealt to champions",
        "magic to champions",
        "magic dmg to champions",
    ],
    "true_to_champ": [
        "true damage dealt to champions",
        "true to champions",
        "true dmg to champions",
    ],
    "total_dealt": ["total damage dealt", "total dealt"],
    "phys_dealt": ["physical damage dealt", "physical dealt"],
    "magic_dealt": ["magic damage dealt", "magic dealt"],
    "true_dealt": ["true damage dealt", "true dealt"],
}

STATS2_LABELS = {
    "largest_critical_strike": [
        "largest critical strike",
        "largest crit",
        "largest critical",
    ],
    "total_damage_to_turrets": ["damage to turrets", "total damage to turrets"],
    "total_damage_to_objectives": [
        "damage to objectives",
        "total damage to objectives",
    ],
    "damage_healed": ["healing done", "damage healed", "healed"],
    "damage_taken": ["damage taken", "dmg taken"],
    "physical_damage_taken": ["physical damage taken", "physical taken"],
    "magic_damage_taken": ["magic damage taken", "magic taken"],
    "true_damage_taken": ["true damage taken", "true taken"],
    "self_mitigated_damage": ["self mitigated damage", "self mitigated"],
}

STATS3_LABELS = {
    "vision_score": ["vision score"],
    "wards_placed": ["wards placed"],
    "wards_destroyed": ["wards destroyed"],
    "control_wards_purchased": ["control wards purchased", "control wards"],
    "gold_earned": ["gold earned"],
    "gold_spent": ["gold spent"],
    "minions_killed": ["minions killed"],
    "neutral_minions_killed": ["neutral minions killed"],
    "neutral_minions_killed_in_team_jungle": [
        "neutral minions killed in team jungle",
        "team jungle",
    ],
    "neutral_minions_killed_in_enemy_jungle": [
        "neutral minions killed in enemy jungle",
        "enemy jungle",
    ],
    "towers_destroyed": ["towers destroyed", "turrets destroyed", "towers"],
    "inhibitors_destroyed": [
        "inhibitors destroyed",
        "inhibitors",
        "inhibitor destroyed",
        "inhibitors destro",
    ],  # looser
}


def find_row_bands(
    img: np.ndarray,
    label_synonyms: Dict[str, List[str]],
    dbg: Optional[Debugger] = None,
    band_half_px: int = None,
) -> Dict[str, Tuple[int, int]]:
    h, w = img.shape[:2]
    if band_half_px is None:
        band_half_px = max(12, int(0.014 * h))  # thicker bands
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
    for key, (topb, bott) in items:
        if topb <= last_bottom:
            delta = last_bottom - topb + 2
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
) -> List[np.ndarray]:
    h, w = img.shape[:2]
    top, bot = yband
    # Y padding to avoid clipping lower/upper digit strokes
    ypad = max(3, int(0.004 * h))
    top = max(0, top - ypad)
    bot = min(h, bot + ypad)
    if centers and len(centers) == 10:
        rects = rects_from_centers(top, bot, centers, w)
    else:
        rects = split_10_columns_fixed(h, w, top, bot)
    if dbg and dbg.enabled:
        dbg.draw_cols(top, bot, rects, f"row:{row_label}")
    return [crop(img, *r) for r in rects]


def parse_stats_generic(
    img: np.ndarray,
    labels: Dict[str, List[str]],
    is_stats1=False,
    dbg: Optional[Debugger] = None,
    page_tag: str = "stats",
) -> Dict[str, Any]:
    h, w = img.shape[:2]
    centers = detect_portrait_centers(img)
    bands = find_row_bands(img, labels, dbg)
    out: Dict[str, Any] = {}
    for key in labels.keys():
        if key not in bands:
            if key == "kda_str" and is_stats1:
                out["kda_str_str"] = [None] * 10
            else:
                out[key] = [None] * 10
            continue
        cells = read_row_values(img, bands[key], centers, dbg, key)
        vals: List[Optional[int]] = []
        if is_stats1 and key == "kda_str":
            kdas: List[Optional[str]] = []
            for idx, cell in enumerate(cells):
                # First pass
                raw = ocr(cell, psm=7, allow="0123456789/ ")
                m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0"))
                if not m:
                    # Salvage: if '/d+/d+' (leading digit missing), widen by scaling and re-OCR
                    if re.search(r"^\s*/\s*\d+\s*/\s*\d+\s*$", raw):
                        up = cv2.copyMakeBorder(cell, 0, 0, 8, 8, cv2.BORDER_REPLICATE)
                        raw2 = ocr(up, psm=6, allow="0123456789/ ")
                        m = re.search(
                            r"\d+\s*/\s*\d+\s*/\s*\d+", raw2.replace("O", "0")
                        )
                    # Second pass anyway
                    if not m:
                        raw2 = ocr(cell, psm=6, allow="0123456789/ ")
                        m = re.search(
                            r"\d+\s*/\s*\d+\s*/\s*\d+", raw2.replace("O", "0")
                        )
                ok = m.group(0).replace(" ", "") if m else None
                kdas.append(ok)
                if dbg:
                    dbg.save_crop(cell, "stats1", "kda_str", idx, text=raw)
            out["kda_str_str"] = kdas
        else:
            for idx, cell in enumerate(cells):
                val, raw = ocr_num_best(cell)
                vals.append(val)
                if dbg:
                    dbg.save_crop(cell, page_tag, key, idx, text=raw)
            out[key] = vals
    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, page_tag)
    if dbg and dbg.enabled:
        dbg.save_annotated(page_tag)
    return out


def parse_stats1(img: np.ndarray, dbg: Optional[Debugger] = None) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS1_LABELS, is_stats1=True, dbg=dbg, page_tag="stats1"
    )
    return {"stats1": inner}


def parse_stats2(img: np.ndarray, dbg: Optional[Debugger] = None) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS2_LABELS, is_stats1=False, dbg=dbg, page_tag="stats2"
    )
    return {"stats2": inner}


def parse_stats3(img: np.ndarray, dbg: Optional[Debugger] = None) -> Dict[str, Any]:
    inner = parse_stats_generic(
        img, STATS3_LABELS, is_stats1=False, dbg=dbg, page_tag="stats3"
    )
    return {"stats3": inner}
