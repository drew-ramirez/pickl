#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
LoL Screenshot → JSON (CLI)
Implements:
- Scoreboard: top 5 rows = team1_side; bottom 5 = the other side
- Stats: test both side hypotheses (left=Red/right=Blue) vs (left=Blue/right=Red)
- Per-team 5v5 assignment (roster ↔ stats columns) using KDA from scoreboard
- Choose hypothesis with lower total assignment cost + team kills sanity check
- Result derived from team1_side x (Victory|Defeat)
- Row-label anchoring for stats tabs; portrait-based column centers with fallback
- Same CLI/flags/output schema as your version

Usage:
python app.py --images ./screens/Game1 \
  --config ./screens/Game1/config.json \
  --out ./out/Game1.json \
  --debug --dump-crops --ocr-boxes \
  --debug-dir ./debug
"""

import argparse, json, os, re, sys, difflib, itertools
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple, Iterable, DefaultDict, Set
from collections import defaultdict
import numpy as np
import cv2
from pathlib import Path
import pytesseract

# If you need to point to tesseract.exe on Windows, set this:
pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

# ----------------------------- Data models -----------------------------


@dataclass
class PlayerMap:
    team: str  # "Blue Side" | "Red Side"
    summoner: str
    champion: str


@dataclass
class ParseConfig:
    team1_side: str
    blue_bans: List[str]
    red_bans: List[str]
    roster: List[PlayerMap]


@dataclass
class PartialState:
    scoreboard: Optional[Dict[str, Any]] = None
    stats1: Optional[Dict[str, Any]] = None
    stats2: Optional[Dict[str, Any]] = None
    stats3: Optional[Dict[str, Any]] = None


# ----------------------------- Debugging -----------------------------


class Debugger:
    def __init__(
        self,
        img: np.ndarray,
        out_dir: str,
        name: str,
        enabled: bool = False,
        dump_crops: bool = False,
        ocr_boxes: bool = False,
    ):
        self.enabled = enabled
        self.dump_crops = dump_crops
        self.ocr_boxes = ocr_boxes
        self.h, self.w = img.shape[:2]
        self.base = img.copy()
        self.canvas = img.copy()
        self.root = Path(out_dir)
        self.name = name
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
            data = pytesseract.image_to_data(
                cv2.cvtColor(img, cv2.COLOR_BGR2RGB),
                output_type=pytesseract.Output.DICT,
            )
        except Exception:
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


# ----------------------------- OCR helpers -----------------------------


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


def crop(img: np.ndarray, top: int, left: int, bottom: int, right: int) -> np.ndarray:
    return img[top:bottom, left:right]


def band(
    img: np.ndarray, y1: float, y2: float, x1: float = 0.0, x2: float = 1.0
) -> np.ndarray:
    h, w = img.shape[:2]
    return img[int(h * y1) : int(h * y2), int(w * x1) : int(w * x2)]


# ----------------------------- Fuzzy helpers -----------------------------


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
        except:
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


# ----------------------------- Column detection (stats) -----------------------------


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


def rects_from_centers(
    y1_abs: int, y2_abs: int, centers: List[int], w: int, pad_px: int = None
) -> List[Tuple[int, int, int, int]]:
    if pad_px is None:
        pad_px = max(6, int(w * 0.005))
    rects = []
    for i, cx in enumerate(centers):
        if i == 0:
            left = int(cx - (centers[i + 1] - cx) / 2)
        else:
            left = int((centers[i - 1] + cx) / 2)
        if i == len(centers) - 1:
            right = int(cx + (cx - centers[i - 1]) / 2)
        else:
            right = int((cx + centers[i + 1]) / 2)
        # widen outermost cells more to avoid clipping first/last digits
        extra = pad_px * (2 if (i == 0 or i == len(centers) - 1) else 1)
        left = max(0, left - extra)
        right = min(w, right + extra)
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


# ----------------------------- Page classification -----------------------------


def header_info(img: np.ndarray) -> Dict[str, Optional[str]]:
    h, w = img.shape[:2]
    head = band(img, 0.08, 0.22, 0.0, 1.0)
    # Try multiple preprocessing strategies because the golden header text is faint
    crops = [head]
    crops.append(cv2.resize(head, None, fx=2.4, fy=2.4, interpolation=cv2.INTER_CUBIC))
    gray = cv2.cvtColor(crops[-1], cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    _, thr = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    thr_bgr = cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR)
    crops.extend([thr_bgr, cv2.bitwise_not(thr_bgr)])

    lines: List[str] = []
    for crop in crops:
        txt = ocr(crop, psm=6)
        lines.extend([ln.strip() for ln in txt.splitlines() if ln.strip()])

    # Look for time and date using relaxed patterns
    time_pattern = re.compile(r"\b\d{1,2}[:.]\d{2}\b")
    date_pattern = re.compile(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b")
    game_time = next((time_pattern.search(ln.replace(" ", ""))).group(0) if time_pattern.search(ln.replace(" ", "")) else None for ln in lines if time_pattern.search(ln.replace(" ", "")))
    if game_time and "." in game_time:
        game_time = game_time.replace(".", ":")
    date_raw = next((date_pattern.search(ln)).group(0) for ln in lines if date_pattern.search(ln))
    if date_raw and len(date_raw.split("/")[-1]) == 2:
        # Expand YY -> 20YY
        parts = date_raw.split("/")
        year = int(parts[2])
        parts[2] = f"{2000 + year:04d}"
        date_raw = "/".join(parts)
    date = date_raw

    result = None
    for ln in lines:
        low = ln.lower()
        if "victory" in low:
            result = "Victory"
            break
        if "defeat" in low:
            result = "Defeat"
            break

    return {"game_time": game_time, "date": date, "result_word": result}


def classify(img: np.ndarray) -> str:
    mid = band(img, 0.16, 0.95, 0.0, 1.0)
    t = ocr(mid, psm=6).lower()
    if "combat" in t and "damage dealt" in t:
        return "stats1"
    if "damage taken and healed" in t or "self mitigated" in t:
        return "stats2"
    if "vision" in t and "income" in t:
        return "stats3"
    return "scoreboard"


# ----------------------------- Label anchoring (stats) -----------------------------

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


# ----------------------------- Scoreboard: anchors -----------------------------


def scoreboard_row_bands(img: np.ndarray) -> List[Tuple[int, int]]:
    """Heuristic body rows split into 10; still used for per-player rows."""
    h, w = img.shape[:2]
    top = int(h * 0.32)
    bot = int(h * 0.88)
    band_h = (bot - top) // 10
    rows = []
    for i in range(10):
        y1 = top + i * band_h + int(0.04 * band_h)
        y2 = top + (i + 1) * band_h - int(0.06 * band_h)
        rows.append((y1, y2))
    return rows


def find_team_labels(img: np.ndarray) -> Dict[str, Tuple[int, int, int, int]]:
    """Find 'TEAM 1' and 'TEAM 2' label boxes."""
    h, _ = img.shape[:2]
    search_windows = [
        (0.0, 1.0, 0.14, 0.40, 6),
        (0.0, 1.0, 0.33, 0.72, 6),
        (0.0, 1.0, 0.08, 0.92, 7),
    ]
    labels: Dict[str, Tuple[int, int, int, int]] = {}
    candidates: List[Tuple[Tuple[int, int, int, int], str]] = []
    seen_tops: List[int] = []
    y_thresh = max(14, int(0.025 * h))
    for x1p, x2p, y1p, y2p, psm in search_windows:
        lines = ocr_lines_from_region(img, x1p, x2p, y1p, y2p, psm=psm)
        for target, key in (("TEAM 1", "TEAM 1"), ("TEAM 2", "TEAM 2")):
            if key in labels:
                continue
            match = best_line_match(target, lines, cutoff=0.35)
            if match:
                labels[key] = match[1]
        for text, bbox in lines:
            nt = norm_text(text)
            if "team" not in nt:
                continue
            top = bbox[0]
            if any(abs(top - t) < y_thresh for t in seen_tops):
                continue
            candidates.append((bbox, text))
            seen_tops.append(top)
        if "TEAM 1" in labels and "TEAM 2" in labels:
            break
    if "TEAM 1" not in labels or "TEAM 2" not in labels:
        candidates.sort(key=lambda item: item[0][0])
        if "TEAM 1" not in labels and candidates:
            labels["TEAM 1"] = candidates[0][0]
        if "TEAM 2" not in labels and len(candidates) > 1:
            labels["TEAM 2"] = candidates[1][0]
    return labels

def _best_gold_from_band(
    img: np.ndarray,
    y1: int,
    y2: int,
    dbg: Optional[Debugger] = None,
    tag: str = "",
) -> Optional[int]:
    """Scan several x-windows and return the largest comma-number in the band."""
    h, w = img.shape[:2]
    x_windows = [
        (0.32, 0.58),
        (0.34, 0.60),
        (0.36, 0.62),
        (0.38, 0.64),
        (0.40, 0.66),
        (0.42, 0.70),
        (0.45, 0.74),
        (0.48, 0.78),
    ]
    best = None
    best_snapshot: Optional[Tuple[np.ndarray, str]] = None
    for idx, (x1p, x2p) in enumerate(x_windows):
        x1, x2 = int(w * x1p), int(w * x2p)
        roi = img[y1:y2, x1:x2]
        raw_txt = ocr(roi, psm=6)
        cleaned = raw_txt.replace(" ", "").replace(".", ",").replace("O", "0")
        nums = [
            int(x.replace(",", ""))
            for x in re.findall(r"\d{1,3}(?:,\d{3})+|\d{4,6}", cleaned)
        ]
        num_best = None
        if not nums:
            val, _ = ocr_num_best(roi, allow_digits="0123456789,", psm=7)
            if val is not None:
                nums.append(val)
                num_best = val
        if dbg and dbg.enabled and dbg.dump_crops:
            info = f"raw={raw_txt}\nclean={cleaned}\nnums={nums}"
            if num_best is not None:
                info += f"\nnum_best={num_best}"
            dbg.save_crop(roi, "scoreboard_totals", f"{tag}_band", idx, text=info)
        pick = [n for n in nums if n >= 25000]
        pool = pick or nums
        if pool:
            cand = max(pool)  # team gold should dominate this band
            best = cand if best is None else max(best, cand)
            if best_snapshot is None or cand >= _snapshot_value(best_snapshot):
                best_snapshot = (
                    roi.copy(),
                    f"raw={raw_txt}\nclean={cleaned}\nchosen={cand}",
                )
    if dbg and dbg.enabled and dbg.dump_crops and best_snapshot:
        roi, info = best_snapshot
        dbg.save_crop(roi, "scoreboard_totals", f"{tag}_band_best", 99, text=info)
    return best


def _snapshot_value(snapshot: Tuple[np.ndarray, str]) -> int:
    m = re.search(r"chosen=(\d+)", snapshot[1])
    return int(m.group(1)) if m else -1


#REPLACE 1)
def read_team_row_totals(
    img: np.ndarray,
    label_bbox: Tuple[int, int, int, int],
    dbg: Optional[Debugger] = None,
    tag: str = "",
) -> Tuple[Optional[Tuple[int, int, int]], Optional[int]]:
    """Given the 'TEAM X' bbox, read KDA (left-mid) and GOLD (right) from the same row band."""
    h, w = img.shape[:2]
    top, left, bottom, right = label_bbox

    # Generous vertical pad so we never miss the row
    ypad = max(10, int(0.02 * h))
    y1 = max(0, top - ypad)
    y2 = min(h, bottom + ypad)

    # KDA: left-mid area (try two windows)
    kda = (None, None, None)
    kda_debug_roi: Optional[np.ndarray] = None
    kda_debug_text = ""
    for attempt, (kx1p, kx2p) in enumerate([(0.12, 0.48), (0.18, 0.52)]):
        kx1, kx2 = int(w * kx1p), int(w * kx2p)
        kroi = img[y1:y2, kx1:kx2]
        ktxt = ocr(kroi, psm=6, allow="0123456789/ ")
        m = re.search(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", ktxt.replace("O", "0"))
        kda_debug_roi = kroi
        kda_debug_text = ktxt
        if dbg and dbg.enabled and dbg.dump_crops:
            dbg.save_crop(
                kroi,
                "scoreboard_totals",
                f"{tag}_kda_attempt",
                attempt,
                text=f"raw={ktxt}",
            )
        if m:
            kda = tuple(map(int, m.groups()))
            break
    if dbg and dbg.enabled and dbg.dump_crops and kda_debug_roi is not None:
        dbg.save_crop(
            kda_debug_roi,
            "scoreboard_totals",
            f"{tag}_kda_final",
            0,
            text=f"raw={kda_debug_text}\nparsed={kda}",
        )

    # GOLD: scan several right-side windows and pick the biggest comma-number
    gold = _best_gold_from_band(img, y1, y2, dbg=dbg, tag=f"{tag}_gold")

    return kda, gold


def _extract_vertical_six(img: np.ndarray, x1: int, x2: int, y1: int, y2: int) -> List[Optional[int]]:
    """
    Read a vertical stack of 6 numbers inside [y1:y2, x1:x2].
    Cluster OCR tokens by Y to form 6 lines (top→bottom). One number per line.
    """
    h, w = img.shape[:2]
    roi = img[y1:y2, x1:x2]
    data = ocr_data(roi, psm=7, allow="0123456789")
    tokens = []
    n = len(data.get("text", []))
    for i in range(n):
        txt = (data["text"][i] or "").strip()
        try:
            conf = float(data["conf"][i])
        except:
            conf = -1.0
        if conf < 0: 
            continue
        if not re.fullmatch(r"\d{1,3}(?:,\d{3})*|\d+", txt):
            continue
        # Keep y (top) in absolute image coords
        y = y1 + int(data["top"][i])
        x = x1 + int(data["left"][i])
        val = int(txt.replace(",", ""))
        tokens.append((y, x, val))

    if not tokens:
        return _extract_vertical_six_contours(img, x1, x2, y1, y2)

    # Sort by Y, then group into lines using a small vertical threshold
    tokens.sort(key=lambda t: t[0])
    dy = max(8, int(0.018 * h))  # line separation threshold
    lines: List[List[Tuple[int,int,int]]] = []
    for t in tokens:
        if not lines or (t[0] - lines[-1][-1][0]) > dy:
            lines.append([t])
        else:
            lines[-1].append(t)

    # If too many/few lines, normalize to 6 by merging/splitting heuristically
    # Keep the top-most 6 lines; if <6, we'll try to refit later
    lines = lines[:6]

    # Choose one number per line: prefer the left-most (stable) and < 20 as a sanity
    out = []
    for line in lines:
        line.sort(key=lambda t: t[1])  # left-most first
        vals = [v for (_, _, v) in line]
        # Prefer values < 20 (objective counts)
        small = [v for v in vals if v <= 20]
        out.append((small or vals)[0] if vals else None)

    # If still not 6 values, pad
    while len(out) < 6:
        out.append(None)
    return out[:6]


def _extract_vertical_six_contours(
    img: np.ndarray, x1: int, x2: int, y1: int, y2: int
) -> List[Optional[int]]:
    """Fallback using contour extraction + per-digit OCR for objective stacks."""
    roi = img[y1:y2, x1:x2]
    if roi.size == 0:
        return [None] * 6

    roi_h = max(1, y2 - y1)
    detections: List[Tuple[float, int]] = []
    scales = [2.4, 3.0]

    for scale in scales:
        scaled = cv2.resize(roi, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        gray = cv2.cvtColor(scaled, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        _, thr = cv2.threshold(
            blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
        )
        contours, _ = cv2.findContours(thr, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for cnt in contours:
            x, y, bw, bh = cv2.boundingRect(cnt)
            if bw * bh < 50:
                continue
            if bh < 12 or bh > scaled.shape[0] * 0.85:
                continue
            if bw > scaled.shape[1] * 0.8:
                continue
            digit = scaled[y : y + bh, x : x + bw]
            val, _ = ocr_num_best(digit, allow_digits="0123456789", psm=7)
            if val is None or val > 12:
                continue
            cy = y1 + (y + bh / 2.0) / scale
            detections.append((cy, val))
        if len(detections) >= 6:
            break

    if not detections:
        return [None] * 6

    detections.sort(key=lambda t: t[0])
    dy = max(10.0, 0.045 * roi_h)
    groups: List[List[int]] = []
    cur_vals: List[int] = []
    cur_y: Optional[float] = None
    for cy, val in detections:
        if cur_vals and cur_y is not None and abs(cy - cur_y) > dy:
            groups.append(cur_vals)
            cur_vals = [val]
            cur_y = cy
        else:
            cur_vals.append(val)
            cur_y = cy if cur_y is None else (cur_y + cy) / 2.0
    if cur_vals:
        groups.append(cur_vals)

    out: List[Optional[int]] = []
    for group in groups[:6]:
        if not group:
            out.append(None)
            continue
        small = [v for v in group if v <= 20]
        out.append((small or group)[0])

    while len(out) < 6:
        out.append(None)
    if len(out) > 6:
        out = out[:6]
    return out
#REPLACE 2)
def read_objectives_six(
    img: np.ndarray, dbg: Optional[Debugger] = None
) -> Tuple[List[Optional[int]], List[Optional[int]]]:
    """
    Find the two 'BANS + OBJECTIVES' labels; for each block, read a VERTICAL stack of 6 numbers.
    Return (top_block_six, bottom_block_six).
    """
    h, w = img.shape[:2]
    # Find labels on the right side
    lines = ocr_lines_from_region(img, 0.58, 1.0, 0.22, 0.90, psm=6)
    strict = [
        bbox
        for (text, bbox) in lines
        if "bans" in norm_text(text) and "objective" in norm_text(text)
    ]
    labels: List[Tuple[int, int, int, int]]
    if len(strict) >= 2:
        labels = strict
    else:
        candidates: List[Tuple[Tuple[int, int, int, int], Set[str]]] = []
        for text, bbox in lines:
            tokens = set(norm_text(text).split())
            if tokens & {"ban", "bans", "objective", "objectives"}:
                candidates.append((bbox, tokens))
        candidates.sort(key=lambda item: item[0][0])
        merged: List[Tuple[Tuple[int, int, int, int], Set[str]]] = []
        gap = max(8, int(0.015 * h))
        for bbox, tokens in candidates:
            top, left, bottom, right = bbox
            if merged:
                prev_bbox, prev_tokens = merged[-1]
                if top <= prev_bbox[2] + gap:
                    merged_bbox = (
                        min(prev_bbox[0], top),
                        min(prev_bbox[1], left),
                        max(prev_bbox[2], bottom),
                        max(prev_bbox[3], right),
                    )
                    merged[-1] = (merged_bbox, prev_tokens | tokens)
                    continue
            merged.append((bbox, tokens))
        labels = [
            bbox
            for bbox, tokens in merged
            if tokens & {"ban", "bans"} and tokens & {"objective", "objectives"}
        ]
    labels.sort(key=lambda b: b[0])  # by top Y

    def block_numbers(bbox: Tuple[int, int, int, int], label: str) -> List[Optional[int]]:
        top, left, bottom, right = bbox
        # Make a tall band starting a little below the label; stop well before the next block
        y1 = min(h - 1, bottom + max(6, int(0.008 * h)))
        y2 = min(h, y1 + max(80, int(0.25 * h)))  # generous; we'll cluster by Y
        band_h = max(1, y2 - y1)
        digits_y1 = min(h - 1, y1 + max(6, int(0.42 * band_h)))
        digits_y2 = y2
        label_w = max(10, right - left)
        pad = max(int(0.015 * w), int(0.06 * label_w))
        base_left = max(0, right - pad - int(0.28 * label_w))
        base_right = min(w, right + pad + int(0.08 * label_w))
        x_ranges = [
            (base_left, base_right),
            (max(0, base_left - int(0.02 * w)), base_right),
            (base_left, min(w, base_right + int(0.02 * w))),
        ]
        for attempt, (x1, x2) in enumerate(x_ranges):
            if x2 - x1 < 12:
                continue
            vals = _extract_vertical_six(img, x1, x2, digits_y1, digits_y2)
            if dbg and dbg.enabled and dbg.dump_crops:
                roi = img[digits_y1:digits_y2, x1:x2]
                dbg.save_crop(
                    roi,
                    "scoreboard_objectives",
                    label,
                    attempt,
                    text=f"vals={vals}",
                )
            # Sanity: 6 numbers and none absurdly large
            if sum(v is not None for v in vals) >= 4 and all((v is None or v <= 20) for v in vals):
                if dbg and dbg.enabled and dbg.dump_crops:
                    dbg.save_crop(
                        img[digits_y1:digits_y2, x1:x2],
                        "scoreboard_objectives",
                        f"{label}_selected",
                        99,
                        text=f"vals={vals}",
                    )
                return vals
        return [None] * 6

    if len(labels) >= 2:
        top6 = block_numbers(labels[0], "top")
        bot6 = block_numbers(labels[1], "bottom")
        return top6, bot6

    return [None] * 6, [None] * 6


# ----------------------------- Scoreboard per-player rows -----------------------------


def find_best_kda_window(
    img: np.ndarray, row_bands: List[Tuple[int, int]]
) -> Tuple[int, int]:
    """Scan horizontally to find an x-window where most rows produce a K/D/A pattern."""
    h, w = img.shape[:2]
    best = None
    best_hits = -1
    for x1p in np.linspace(0.34, 0.72, 17):
        x2p = x1p + 0.14
        x1, x2 = int(w * x1p), int(w * x2p)
        hits = 0
        for y1, y2 in row_bands:
            cell = img[y1:y2, x1:x2]
            raw = ocr(cell, psm=7, allow="0123456789/ ")
            if re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0")):
                hits += 1
        if hits > best_hits:
            best_hits = hits
            best = (x1, x2)
    if best is None:
        best = (int(w * 0.46), int(w * 0.60))
    return best


def read_scoreboard_kdas(
    img: np.ndarray,
    row_bands: List[Tuple[int, int]],
    x1: int,
    x2: int,
    dbg: Optional[Debugger] = None,
) -> List[Optional[str]]:
    kdastrs = []
    for i, (y1, y2) in enumerate(row_bands):
        cell = img[max(0, y1 - 2) : min(img.shape[0], y2 + 2), x1:x2]  # small y padding
        raw = ocr(cell, psm=7, allow="0123456789/ ")
        m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0"))
        kdastrs.append(m.group(0).replace(" ", "") if m else None)
    return kdastrs


def read_scoreboard_names(
    img: np.ndarray, row_bands: List[Tuple[int, int]], dbg: Optional[Debugger] = None
) -> List[Optional[str]]:
    h, w = img.shape[:2]
    x1, x2 = int(w * 0.07), int(w * 0.27)
    names = []
    for y1, y2 in row_bands:
        cell = img[y1:y2, x1:x2]
        raw = ocr(cell, psm=7)
        toks = re.findall(r"[A-Za-z0-9][A-Za-z0-9\s_]*", raw)
        name = max((t.strip() for t in toks), key=lambda s: len(s), default=None)
        names.append(name)
    return names


def match_names_to_roster(
    names: List[Optional[str]], roster: List[PlayerMap]
) -> List[Optional[int]]:
    """Return for each row index the roster index it matches (or None)."""
    roster_norm = [norm_text(p.summoner) for p in roster]
    out: List[Optional[int]] = []
    for nm in names:
        if not nm:
            out.append(None)
            continue
        nn = norm_text(nm)
        best_i, best_s = None, 0.0
        for i, rn in enumerate(roster_norm):
            s = difflib.SequenceMatcher(None, nn, rn).ratio()
            if s > best_s:
                best_s, best_i = s, i
        out.append(best_i if best_s >= 0.70 else None)
    return out


# ----------------------------- Parsers -----------------------------


def parse_scoreboard(
    img: np.ndarray, team1_side: str, dbg: Optional[Debugger] = None
) -> Dict[str, Any]:
    h, w = img.shape[:2]
    head = header_info(img)

    # Anchored totals via TEAM 1 / TEAM 2
    labels = find_team_labels(img)
    team1_kda = team2_kda = (None, None, None)
    team1_gold = team2_gold = None
    if "TEAM 1" in labels:
        team1_kda, team1_gold = read_team_row_totals(
            img, labels["TEAM 1"], dbg=dbg, tag="team1"
        )
    if "TEAM 2" in labels:
        team2_kda, team2_gold = read_team_row_totals(
            img, labels["TEAM 2"], dbg=dbg, tag="team2"
        )

    # Fallback wide-strip if anchors failed
    if (
        all(x is None for x in team1_kda)
        or all(x is None for x in team2_kda)
        or team1_gold is None
        or team2_gold is None
    ):
        gold_strip = band(img, 0.18, 0.55, 0.46, 0.92)
        gold_data = ocr_data(gold_strip, psm=6)
        base_y = int(h * 0.18)
        gold_tokens: List[Tuple[int, int]] = []
        for i in range(len(gold_data.get("text", []))):
            txt = (gold_data["text"][i] or "").strip()
            if not txt:
                continue
            cleaned = txt.replace(" ", "").replace(".", ",").replace("O", "0")
            if not re.fullmatch(r"\d{1,3}(?:,\d{3})+|\d{4,6}", cleaned):
                continue
            val = int(cleaned.replace(",", ""))
            abs_y = base_y + int(gold_data["top"][i])
            gold_tokens.append((abs_y, val))
        gold_tokens.sort(key=lambda t: t[0])
        grouped_vals: List[int] = []
        if gold_tokens:
            thresh = max(12, int(0.02 * h))
            group_start = gold_tokens[0][0]
            current_vals = [gold_tokens[0][1]]
            for y, val in gold_tokens[1:]:
                if y - group_start > thresh:
                    grouped_vals.append(max(current_vals))
                    group_start = y
                    current_vals = [val]
                else:
                    current_vals.append(val)
            grouped_vals.append(max(current_vals))
        if grouped_vals:
            if team1_gold is None:
                team1_gold = grouped_vals[0]
            if team2_gold is None and len(grouped_vals) > 1:
                team2_gold = grouped_vals[1]
        fallback_notes = [
            f"tokens={gold_tokens}",
            f"grouped_vals={grouped_vals}",
        ]
        if team1_gold is None or team2_gold is None:
            gold_text = ocr(gold_strip, psm=6)
            nums = [
                int(n.replace(",", ""))
                for n in re.findall(r"\d{2,3},?\d{0,3}", gold_text.replace(".", ","))
            ]
            if team1_gold is None and nums:
                team1_gold = nums[0]
            if team2_gold is None and len(nums) > 1:
                team2_gold = nums[1]
            fallback_notes.append(f"wide_nums={nums}")
        fallback_notes.append(f"team1_gold={team1_gold}")
        fallback_notes.append(f"team2_gold={team2_gold}")
        if dbg and dbg.enabled and dbg.dump_crops:
            dbg.save_crop(
                gold_strip,
                "scoreboard_totals",
                "fallback_gold_strip",
                0,
                text="\n".join(fallback_notes),
            )

        kda_strip = band(img, 0.20, 0.31, 0.12, 0.48)
        kda_text = ocr(kda_strip, psm=6)
        triplets = re.findall(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", kda_text)
        if all(x is None for x in team1_kda) and len(triplets) > 0:
            team1_kda = tuple(map(int, triplets[0]))
        if all(x is None for x in team2_kda) and len(triplets) > 1:
            team2_kda = tuple(map(int, triplets[1]))
        if dbg and dbg.enabled and dbg.dump_crops:
            dbg.save_crop(
                kda_strip,
                "scoreboard_totals",
                "fallback_kda_strip",
                0,
                text=f"text={kda_text}\ntriplets={triplets}",
            )

    # Objectives: two "BANS + OBJECTIVES" labels => 6 nums each
    top6, bot6 = read_objectives_six(img, dbg=dbg)

    # Per-player rows (names + KDAs)
    rows = scoreboard_row_bands(img)
    kx1, kx2 = find_best_kda_window(img, rows)
    kdastrs = read_scoreboard_kdas(img, rows, kx1, kx2, dbg)
    names = read_scoreboard_names(img, rows, dbg)

    # Assign top/bottom to sides based on team1_side
    top_side = team1_side
    bottom_side = "Blue Side" if top_side == "Red Side" else "Red Side"
    per_player = []
    for i in range(10):
        team = top_side if i < 5 else bottom_side
        per_player.append({"row": i, "team": team, "name": names[i], "kda": kdastrs[i]})

    # Winner side
    result_word = head.get("result_word")
    if result_word and team1_side in ("Blue Side", "Red Side"):
        winner_side = (
            team1_side
            if result_word == "Victory"
            else ("Red Side" if team1_side == "Blue Side" else "Blue Side")
        )
    else:
        winner_side = None

    # Map team1/team2 to actual Blue/Red
    if team1_side == "Blue Side":
        blue_kda, red_kda = team1_kda, team2_kda
        blue_gold, red_gold = team1_gold, team2_gold
        blue_objs, red_objs = top6, bot6
    else:
        blue_kda, red_kda = team2_kda, team1_kda
        blue_gold, red_gold = team2_gold, team1_gold
        blue_objs, red_objs = bot6, top6

    if dbg and dbg.enabled:
        if dbg.ocr_boxes:
            dbg.overlay_ocr_boxes(img, "scoreboard")
        dbg.save_annotated("scoreboard")

    return {
        "meta": {
            "result": winner_side,
            "map": "Summoner's Rift",
            "queue": "Custom",
            "game_time": head.get("game_time"),
            "date": head.get("date"),
            "game_id": None,
        },
        "team1_kda": team1_kda,
        "team2_kda": team2_kda,
        "team1_gold": team1_gold,
        "team2_gold": team2_gold,
        "team1_objs": top6 if team1_side == "Blue Side" else bot6,
        "team2_objs": bot6 if team1_side == "Blue Side" else top6,
        "rows": per_player,
        "top_side": top_side,
        "bottom_side": bottom_side,
        "blue_totals": {"kda": blue_kda, "gold": blue_gold, "objs": blue_objs},
        "red_totals": {"kda": red_kda, "gold": red_gold, "objs": red_objs},
    }


# ----------------------------- Stats parsers -----------------------------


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


# ----------------------------- Mapping & Hypothesis test -----------------------------


def levenshtein(a: Optional[str], b: Optional[str]) -> int:
    if a == b:
        return 0
    if a is None or b is None:
        return 9_999
    a, b = a.strip(), b.strip()
    da, db = len(a), len(b)
    dp = [[0] * (db + 1) for _ in range(da + 1)]
    for i in range(da + 1):
        dp[i][0] = i
    for j in range(db + 1):
        dp[0][j] = j
    for i in range(1, da + 1):
        ai = a[i - 1]
        for j in range(1, db + 1):
            cost = 0 if ai == b[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    return dp[da][db]


def parse_kills(kda: Optional[str]) -> Optional[int]:
    if not kda:
        return None
    m = re.match(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", kda)
    return int(m.group(1)) if m else None


def build_sb_kda_targets(
    scoreboard: Dict[str, Any], cfg: ParseConfig
) -> Dict[str, List[Optional[str]]]:
    """Return per-team list (length 5) of scoreboard KDAs aligned to roster order."""
    rows = scoreboard.get("rows", [])
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    def find_row_kda_for_name(team: str, summ: str) -> Optional[str]:
        for r in rows:
            if r.get("team") == team and r.get("name"):
                if (
                    difflib.SequenceMatcher(
                        None, norm_text(r["name"]), norm_text(summ)
                    ).ratio()
                    >= 0.70
                ):
                    return r.get("kda")
        return None

    blue_targets = [find_row_kda_for_name("Blue Side", p.summoner) for p in blue_roster]
    red_targets = [find_row_kda_for_name("Red Side", p.summoner) for p in red_roster]
    return {"Blue Side": blue_targets, "Red Side": red_targets}


def assignment_cost(
    targets: List[Optional[str]], cols_kda: List[Optional[str]]
) -> Tuple[int, Tuple[int, ...]]:
    """Brute-force 5! to find min Levenshtein total cost; returns (cost, perm)."""
    costs = [[levenshtein(targets[i], cols_kda[j]) for j in range(5)] for i in range(5)]
    best_perm = None
    best_cost = 1_000_000
    for perm in itertools.permutations(range(5)):
        c = sum(costs[i][perm[i]] for i in range(5))
        if c < best_cost:
            best_cost = c
            best_perm = perm
    return best_cost, best_perm


def choose_hypothesis(state: PartialState, cfg: ParseConfig) -> Dict[str, Any]:
    """
    Try both hypotheses:
      H1: left=Red, right=Blue
      H2: left=Blue, right=Red
    For each, per-team assignment vs scoreboard KDAs.
    Score by (total_cost, kill_mismatch) and pick best.
    """
    assert state.stats1 is not None and state.scoreboard is not None

    stats_kda = state.stats1.get("kda_str_str", [None] * 10)
    targets = build_sb_kda_targets(state.scoreboard, cfg)

    # Scoreboard team kills from anchored totals (preferred) or header tuples
    blue_team_kills = state.scoreboard.get("blue_totals", {}).get(
        "kda", (None, None, None)
    )[0]
    red_team_kills = state.scoreboard.get("red_totals", {}).get(
        "kda", (None, None, None)
    )[0]
    if blue_team_kills is None or red_team_kills is None:
        t1 = state.scoreboard.get("team1_kda", (None, None, None))
        t2 = state.scoreboard.get("team2_kda", (None, None, None))
        if cfg.team1_side == "Blue Side":
            blue_team_kills = blue_team_kills or t1[0]
            red_team_kills = red_team_kills or t2[0]
        else:
            blue_team_kills = blue_team_kills or t2[0]
            red_team_kills = red_team_kills or t1[0]

    hypotheses = [
        {"left": "Red Side", "right": "Blue Side"},
        {"left": "Blue Side", "right": "Red Side"},
    ]
    results = []

    for hyp in hypotheses:
        cols_for_team = {
            hyp["left"]: list(range(0, 5)),
            hyp["right"]: list(range(5, 10)),
        }
        team_cols_kda = {
            team: [stats_kda[c] for c in cols] for team, cols in cols_for_team.items()
        }

        red_cost, red_perm = assignment_cost(
            targets["Red Side"], team_cols_kda["Red Side"]
        )
        blue_cost, blue_perm = assignment_cost(
            targets["Blue Side"], team_cols_kda["Blue Side"]
        )
        total_cost = (red_cost if red_perm else 1_000_000) + (
            blue_cost if blue_perm else 1_000_000
        )

        mapped_cols_red = (
            [cols_for_team["Red Side"][red_perm[i]] for i in range(5)]
            if red_perm
            else list(range(5, 10))
        )
        mapped_cols_blue = (
            [cols_for_team["Blue Side"][blue_perm[i]] for i in range(5)]
            if blue_perm
            else list(range(0, 5))
        )

        def sum_kills(mapped_cols: List[int]) -> Optional[int]:
            ks = [parse_kills(stats_kda[c]) for c in mapped_cols]
            return None if any(k is None for k in ks) else sum(ks)

        red_stats_kills = sum_kills(mapped_cols_red)
        blue_stats_kills = sum_kills(mapped_cols_blue)

        kill_mismatch = 0
        if red_team_kills is not None and red_stats_kills is not None:
            kill_mismatch += abs(red_stats_kills - red_team_kills)
        if blue_team_kills is not None and blue_stats_kills is not None:
            kill_mismatch += abs(blue_stats_kills - blue_team_kills)

        results.append(
            {
                "hyp": hyp,
                "total_cost": total_cost,
                "kill_mismatch": kill_mismatch,
                "mapped_cols": {
                    "Red Side": mapped_cols_red,
                    "Blue Side": mapped_cols_blue,
                },
            }
        )

    results.sort(key=lambda r: (r["total_cost"], r["kill_mismatch"]))
    best = results[0]
    if len(results) > 1 and results[0]["total_cost"] == results[1]["total_cost"]:
        if results[1]["kill_mismatch"] < results[0]["kill_mismatch"]:
            best = results[1]
    return best


# ----------------------------- Merge -----------------------------


def to_schema(state: PartialState, cfg: ParseConfig) -> Dict[str, Any]:
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")

    meta = state.scoreboard["meta"]

    # Raw column buckets (0..9 left→right)
    col_buckets: List[Dict[str, Any]] = [
        {
            "combat": {
                "kda": None,
                "largest_killing_spree": None,
                "largest_multi_kill": None,
                "crowd_control_score": None,
            },
            "damage_dealt": {
                "total_to_champions": None,
                "physical_to_champions": None,
                "magic_to_champions": None,
                "true_to_champions": None,
                "total_dealt": None,
                "physical_dealt": None,
                "magic_dealt": None,
                "true_dealt": None,
                "largest_critical_strike": None,
                "total_damage_to_turrets": None,
                "total_damage_to_objectives": None,
            },
            "damage_taken_and_healed": {
                "damage_healed": None,
                "damage_taken": None,
                "physical_damage_taken": None,
                "magic_damage_taken": None,
                "true_damage_taken": None,
                "self_mitigated_damage": None,
            },
            "vision": {
                "vision_score": None,
                "wards_placed": None,
                "wards_destroyed": None,
                "control_wards_purchased": None,
            },
            "income_and_minions": {
                "gold_earned": None,
                "gold_spent": None,
                "minions_killed": None,
                "neutral_minions_killed": None,
                "neutral_minions_killed_in_team_jungle": None,
                "neutral_minions_killed_in_enemy_jungle": None,
            },
            "misc": {"towers_destroyed": None, "inhibitors_destroyed": None},
        }
        for _ in range(10)
    ]

    # Fill from stats pages
    if state.stats1:
        s1 = state.stats1
        for i, k in enumerate(s1.get("kda_str_str", [None] * 10)):
            col_buckets[i]["combat"]["kda"] = k
        maps1 = {
            "largest_spree": ("combat", "largest_killing_spree"),
            "largest_multi": ("combat", "largest_multi_kill"),
            "cc_score": ("combat", "crowd_control_score"),
            "tdtc": ("damage_dealt", "total_to_champions"),
            "phys_to_champ": ("damage_dealt", "physical_to_champions"),
            "magic_to_champ": ("damage_dealt", "magic_to_champions"),
            "true_to_champ": ("damage_dealt", "true_to_champions"),
            "total_dealt": ("damage_dealt", "total_dealt"),
            "phys_dealt": ("damage_dealt", "physical_dealt"),
            "magic_dealt": ("damage_dealt", "magic_dealt"),
            "true_dealt": ("damage_dealt", "true_dealt"),
            "largest_critical_strike": ("damage_dealt", "largest_critical_strike"),
        }
        for key, (sect, field) in maps1.items():
            if key in s1:
                vec = s1.get(key, [None] * 10)
                for i, val in enumerate(vec):
                    col_buckets[i][sect][field] = val

    if state.stats2:
        s2 = state.stats2
        if "total_damage_to_turrets" in s2:
            for i, val in enumerate(s2.get("total_damage_to_turrets", [None] * 10)):
                col_buckets[i]["damage_dealt"]["total_damage_to_turrets"] = val
        if "total_damage_to_objectives" in s2:
            for i, val in enumerate(s2.get("total_damage_to_objectives", [None] * 10)):
                col_buckets[i]["damage_dealt"]["total_damage_to_objectives"] = val
        for key in [
            "largest_critical_strike",
            "damage_healed",
            "damage_taken",
            "physical_damage_taken",
            "magic_damage_taken",
            "true_damage_taken",
            "self_mitigated_damage",
        ]:
            if key in s2:
                vec = s2.get(key, [None] * 10)
                for i, val in enumerate(vec):
                    if key == "largest_critical_strike":
                        col_buckets[i]["damage_dealt"][key] = val
                    else:
                        col_buckets[i]["damage_taken_and_healed"][key] = val

    if state.stats3:
        s3 = state.stats3
        for key in [
            "vision_score",
            "wards_placed",
            "wards_destroyed",
            "control_wards_purchased",
        ]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["vision"][key] = val
        for key in [
            "gold_earned",
            "gold_spent",
            "minions_killed",
            "neutral_minions_killed",
            "neutral_minions_killed_in_team_jungle",
            "neutral_minions_killed_in_enemy_jungle",
        ]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["income_and_minions"][key] = val
        for key in ["towers_destroyed", "inhibitors_destroyed"]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["misc"][key] = val

    # Compute best side hypothesis and per-team column mapping
    if not state.stats1:
        mapped_cols = {"Red Side": list(range(0, 5)), "Blue Side": list(range(5, 10))}
    else:
        best = choose_hypothesis(state, cfg)
        mapped_cols = best["mapped_cols"]

    # Build teams using roster order + mapped columns
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    # Totals already anchored in parse_scoreboard()
    blue_tot = state.scoreboard.get("blue_totals", {})
    red_tot = state.scoreboard.get("red_totals", {})

    def roster_targets_from_scoreboard(team: str) -> List[Optional[str]]:
        return build_sb_kda_targets(state.scoreboard, cfg)[team]

    def bake_team(
        name: str,
        roster5: List[PlayerMap],
        mapped_cols_for_team: List[int],
        totals,
        bans,
    ):
        out_players = []
        # For KDA backfill
        targets = roster_targets_from_scoreboard(name)
        for i, p in enumerate(roster5):
            col_idx = mapped_cols_for_team[i]
            base = col_buckets[col_idx]
            # Backfill KDA if null/invalid with scoreboard per-player KDA (targets[i])
            kda_val = base["combat"]["kda"]
            if not (kda_val and re.match(r"^\d+/\d+/\d+$", kda_val)):
                if targets and i < len(targets) and targets[i]:
                    base["combat"]["kda"] = targets[i].replace(" ", "")
            out_players.append(
                {
                    "team": name,
                    "summoner": p.summoner,
                    "champion": p.champion,
                    "combat": base["combat"],
                    "damage_dealt": base["damage_dealt"],
                    "damage_taken_and_healed": base["damage_taken_and_healed"],
                    "vision": base["vision"],
                    "income_and_minions": base["income_and_minions"],
                    "misc": base["misc"],
                }
            )
        kda = list(totals.get("kda", (None, None, None)))
        gold = totals.get("gold")
        objs = totals.get("objs", [None] * 6)
        return {
            "name": name,
            "kills_deaths_assists": kda,
            "team_gold_earned_display": gold,
            "objectives_from_scoreboard_order": objs,
            "bans": bans,
            "players": out_players,
        }

    blue_team = bake_team(
        "Blue Side", blue_roster, mapped_cols["Blue Side"], blue_tot, cfg.blue_bans
    )
    red_team = bake_team(
        "Red Side", red_roster, mapped_cols["Red Side"], red_tot, cfg.red_bans
    )

    return {"meta": meta, "teams": [blue_team, red_team]}


# ----------------------------- Runner -----------------------------


def load_config(path: Optional[str], args) -> ParseConfig:
    roster: List[PlayerMap] = []
    blue_bans: List[str] = []
    red_bans: List[str] = []
    team1_side = args.team1_side

    if path and Path(path).exists():
        with open(path, "r", encoding="utf-8") as f:
            cfg = json.load(f)
        team1_side = cfg.get("team1_side", team1_side)
        blue_bans = cfg.get("blue_bans", [])
        red_bans = cfg.get("red_bans", [])
        roster = [PlayerMap(**p) for p in cfg.get("roster", [])]

    if args.blue_bans:
        blue_bans = [b.strip() for b in args.blue_bans.split(",") if b.strip()]
    if args.red_bans:
        red_bans = [b.strip() for b in args.red_bans.split(",") if b.strip()]

    if args.roster_file:
        with open(args.roster_file, "r", encoding="utf-8") as f:
            js = json.load(f)
        roster = [PlayerMap(**p) for p in js]

    if not roster:
        raise SystemExit(
            "Roster missing. Provide --config with 'roster' or --roster-file."
        )

    return ParseConfig(
        team1_side=team1_side, blue_bans=blue_bans, red_bans=red_bans, roster=roster
    )


def main():
    ap = argparse.ArgumentParser(
        description="Parse a folder of LoL screenshots into one JSON."
    )
    ap.add_argument(
        "--images", required=True, help="Folder with the 4 screenshots (any order)."
    )
    ap.add_argument("--config", help="JSON config with team1_side, bans, roster.")
    ap.add_argument(
        "--team1-side",
        default="Blue Side",
        help="'Blue Side' or 'Red Side' (which is Team 1 in header).",
    )
    ap.add_argument("--blue-bans", help="Comma list")
    ap.add_argument("--red-bans", help="Comma list")
    ap.add_argument("--roster-file", help="JSON array of {team,summoner,champion}.")
    ap.add_argument("--out", default="./output.json", help="Output JSON path.")
    ap.add_argument("--debug", action="store_true", help="Write annotated overlays.")
    ap.add_argument(
        "--debug-dir", default="./debug", help="Where to store debug outputs."
    )
    ap.add_argument(
        "--dump-crops", action="store_true", help="Save each cell crop + OCR text."
    )
    ap.add_argument(
        "--ocr-boxes", action="store_true", help="Overlay Tesseract word boxes."
    )

    args = ap.parse_args()

    cfg = load_config(args.config, args)

    # collect images
    image_dir = Path(args.images)
    if not image_dir.exists():
        raise SystemExit(f"Images folder not found: {image_dir}")

    files = [
        str(p)
        for p in image_dir.iterdir()
        if p.suffix.lower() in [".png", ".jpg", ".jpeg", ".webp"]
    ]
    if not files:
        raise SystemExit("No image files found in folder.")

    # detect pages
    state = PartialState()
    for fp in sorted(files):
        img = imread(fp)
        kind = classify(img)
        print(f"[classify] {Path(fp).name} -> {kind}")
        dbg = Debugger(
            img,
            args.debug_dir,
            Path(fp).stem,
            enabled=args.debug,
            dump_crops=args.dump_crops,
            ocr_boxes=args.ocr_boxes,
        )

        if kind == "scoreboard" and state.scoreboard is None:
            state.scoreboard = parse_scoreboard(img, cfg.team1_side, dbg)
        elif kind == "stats1" and state.stats1 is None:
            state.stats1 = parse_stats1(img, dbg)["stats1"]
        elif kind == "stats2" and state.stats2 is None:
            state.stats2 = parse_stats2(img, dbg)["stats2"]
        elif kind == "stats3" and state.stats3 is None:
            state.stats3 = parse_stats3(img, dbg)["stats3"]

    missing = [k for k, v in vars(state).items() if v is None]
    if missing:
        print(
            f"[warn] Missing tabs: {missing}. JSON will contain nulls where unavailable.",
            file=sys.stderr,
        )

    # merge & write
    merged = to_schema(state, cfg)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    print(f"[ok] Wrote {out_path.resolve()}")


if __name__ == "__main__":
    main()
