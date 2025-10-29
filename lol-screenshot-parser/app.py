#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
LoL Screenshot → JSON (CLI)
Usage examples:

# Using a config JSON (see sample below)
python app.py --images ./screens/2025-10-24-Game1 --config ./config.json --out ../frontend/static/games/2025-10-24-Customs-Game1.json

# Or inline flags + roster file
python app.py --images ./screens/2025-10-24-Game1 \
  --team1-side "Blue Side" \
  --blue-bans "Zilean,Irelia,Kayle,Darius,Dr. Mundo" \
  --red-bans "Rengar,Yasuo,Mordekaiser,Tahm Kench,Sion" \
  --roster-file ./roster.json \
  --out ./output.json
"""
import argparse, json, os, re, sys, difflib, itertools
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple, Iterable, DefaultDict
from collections import defaultdict
from PIL import Image
import numpy as np
import cv2
from pathlib import Path
import pytesseract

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


def ocr_data(img: np.ndarray, psm=6) -> Dict[str, List]:
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    return pytesseract.image_to_data(
        rgb, output_type=pytesseract.Output.DICT, config=f"--oem 3 --psm {psm}"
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
            val = int(m.group(0).replace(",", ""))
            best_val, best_txt = val, txt
            break
    return best_val, best_txt


def extract_int(text: str) -> Optional[int]:
    if not text:
        return None
    m = re.search(r"[\d,]+", text.replace("O", "0"))
    if not m:
        return None
    return int(m.group(0).replace(",", ""))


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
    s = re.sub(r"[^a-z0-9\s/]+", " ", s)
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


def ocr_lines_from_left_gutter(
    img: np.ndarray, x1_pct=0.02, x2_pct=0.24, y1_pct=0.18, y2_pct=0.95, psm=6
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


# ----------------------------- Column detection (stats) -----------------------------


def detect_portrait_centers(
    img: np.ndarray, tries: List[Tuple[float, float, float, float]] = None
) -> Optional[List[int]]:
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
        rows_guess = max(16, int(min(h, w) * 0.018))
        cols_guess = max(40, int(min(h, w) * 0.045))
        circles = cv2.HoughCircles(
            gray,
            cv2.HOUGH_GRADIENT,
            dp=1.2,
            minDist=int(w * 0.06),
            param1=80,
            param2=20,
            minRadius=int(rows_guess * 0.6),
            maxRadius=int(cols_guess * 1.6),
        )
        if circles is None:
            continue
        circ = np.uint16(np.around(circles))[0]
        xs = sorted([int(x1p * w + c[0]) for c in circ])
        xs = sorted(xs)
        filtered = []
        for x in xs:
            if not filtered or abs(x - filtered[-1]) > int(w * 0.03):
                filtered.append(x)
        if len(filtered) >= 9:
            candidates.append(filtered)
    if not candidates:
        return None
    best = None
    best_score = 1e9
    for xs in candidates:
        if len(xs) > 10:
            xs2 = xs[:]
            while len(xs2) > 10:
                diffs = [xs2[i + 1] - xs2[i] for i in range(len(xs2) - 1)]
                idx = int(np.argmin(diffs))
                if idx + 2 < len(xs2) and diffs[idx] > diffs[idx + 1]:
                    xs2.pop(idx + 1)
                else:
                    xs2.pop(idx)
            xs_use = xs2
        elif len(xs) < 10:
            continue
        else:
            xs_use = xs
        gaps = np.diff(xs_use)
        score = np.var(gaps)
        if score < best_score:
            best_score = score
            best = xs_use
    return best


def rects_from_centers(
    y1_abs: int, y2_abs: int, centers: List[int], w: int, pad_px: int = None
) -> List[Tuple[int, int, int, int]]:
    if pad_px is None:
        pad_px = max(4, int(w * 0.004))
    rects = []
    for i, cx in enumerate(centers):
        if i == 0:
            left = max(
                0,
                int((centers[i] + centers[i]) / 2 - (centers[i + 1] - centers[i]) / 2),
            )
        else:
            left = int((centers[i - 1] + centers[i]) / 2)
        if i == len(centers) - 1:
            right = min(
                w,
                int((centers[i] + centers[i]) / 2 + (centers[i] - centers[i - 1]) / 2),
            )
        else:
            right = int((centers[i] + centers[i + 1]) / 2)
        left = max(0, left - pad_px)
        right = min(w, right + pad_px)
        rects.append((y1_abs, left, y2_abs, right))
    return rects


def split_10_columns_fixed(
    h: int, w: int, y1_abs: int, y2_abs: int, x1: float = 0.24, x2: float = 0.985
) -> List[Tuple[int, int, int, int]]:
    L = int(w * x1)
    R = int(w * x2)
    cw = (R - L) // 10
    return [(y1_abs, L + i * cw, y2_abs, L + (i + 1) * cw) for i in range(10)]


# ----------------------------- Page classification -----------------------------


def header_info(img: np.ndarray) -> Dict[str, Optional[str]]:
    head = band(img, 0.0, 0.14, 0.0, 1.0)
    t = ocr(head, psm=6)
    lines = [ln.strip() for ln in t.splitlines() if ln.strip()]
    game_time = next((ln for ln in lines if re.match(r"^\d{1,2}:\d{2}$", ln)), None)
    date = next((ln for ln in lines if re.match(r"^\d{2}/\d{2}/\d{4}$", ln)), None)
    result = (
        "Victory"
        if any("victory" in ln.lower() for ln in lines)
        else ("Defeat" if any("defeat" in ln.lower() for ln in lines) else None)
    )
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
    "inhibitors_destroyed": ["inhibitors destroyed", "inhibitors"],
}


def find_row_bands(
    img: np.ndarray,
    label_synonyms: Dict[str, List[str]],
    dbg: Optional[Debugger] = None,
    band_half_px: int = None,
) -> Dict[str, Tuple[int, int]]:
    h, w = img.shape[:2]
    if band_half_px is None:
        band_half_px = max(10, int(0.012 * h))
    lines = ocr_lines_from_left_gutter(img)
    out: Dict[str, Tuple[int, int]] = {}
    for key, syns in label_synonyms.items():
        best: Optional[Tuple[str, Tuple[int, int, int, int], float]] = None
        for s in syns:
            cand = best_line_match(s, lines, cutoff=0.75 if len(s) < 10 else 0.8)
            if cand and (best is None or cand[2] > best[2]):
                best = cand
        if best:
            (top, left, bottom, right) = best[1]
            ymid = (top + bottom) // 2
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
    return out


# ----------------------------- Scoreboard: per-player rows -----------------------------


def scoreboard_row_bands(img: np.ndarray) -> List[Tuple[int, int]]:
    """Heuristic: take a tall mid body and split into 10 equal row bands."""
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
    # fallback window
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
        cell = img[y1:y2, x1:x2]
        raw = ocr(cell, psm=7, allow="0123456789/ ")
        m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0"))
        kdastrs.append(m.group(0).replace(" ", "") if m else None)
        if dbg:
            dbg.save_crop(cell, "scoreboard", f"kda_row_{i}", 0, text=raw)
    return kdastrs


def read_scoreboard_names(
    img: np.ndarray, row_bands: List[Tuple[int, int]], dbg: Optional[Debugger] = None
) -> List[Optional[str]]:
    """OCR a left name band; tolerant to differing fonts/cases."""
    h, w = img.shape[:2]
    x1, x2 = int(w * 0.07), int(w * 0.27)
    names = []
    for i, (y1, y2) in enumerate(row_bands):
        cell = img[y1:y2, x1:x2]
        raw = ocr(cell, psm=7)
        # take the longest alnum token
        toks = re.findall(r"[A-Za-z0-9][A-Za-z0-9\s_]*", raw)
        name = max((t.strip() for t in toks), key=lambda s: len(s), default=None)
        names.append(name)
        if dbg:
            dbg.save_crop(cell, "scoreboard", f"name_row_{i}", 0, text=raw)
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

    # Team aggregates
    gold_strip = band(img, 0.20, 0.31, 0.50, 0.88)
    gold_text = ocr(gold_strip, psm=6)
    nums = [int(n.replace(",", "")) for n in re.findall(r"\d{2,3},?\d{0,3}", gold_text)]
    team1_gold = nums[0] if nums else None
    team2_gold = nums[1] if len(nums) > 1 else None

    kda_strip = band(img, 0.20, 0.31, 0.12, 0.48)
    kda_text = ocr(kda_strip, psm=6)
    triplets = re.findall(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", kda_text)
    t1 = tuple(map(int, triplets[0])) if triplets else (None, None, None)
    t2 = tuple(map(int, triplets[1])) if len(triplets) > 1 else (None, None, None)

    obj_strip = band(img, 0.30, 0.76, 0.80, 1.0)
    obj_text = ocr(obj_strip, psm=6)
    digits = [int(n) for n in re.findall(r"\b\d+\b", obj_text)]
    team1_objs = digits[0:7] if len(digits) >= 14 else ([None] * 7)
    team2_objs = digits[7:14] if len(digits) >= 14 else ([None] * 7)

    # Per-player rows
    rows = scoreboard_row_bands(img)
    kx1, kx2 = find_best_kda_window(img, rows)
    kdastrs = read_scoreboard_kdas(img, rows, kx1, kx2, dbg)
    names = read_scoreboard_names(img, rows, dbg)
    # Top 5 = Blue, Bottom 5 = Red
    per_player = []
    for i in range(10):
        team = "Blue Side" if i < 5 else "Red Side"
        per_player.append({"row": i, "team": team, "name": names[i], "kda": kdastrs[i]})

    # result side
    result_word = head.get("result_word")
    if result_word and team1_side in ("Blue Side", "Red Side"):
        winner_side = (
            team1_side
            if result_word == "Victory"
            else ("Red Side" if team1_side == "Blue Side" else "Blue Side")
        )
    else:
        winner_side = None

    if dbg and dbg.enabled:
        dbg.rect_pct(0.00, 0.14, 0.00, 1.00, "HEADER", color=(0, 255, 255))
        dbg.rect_pct(0.30, 0.76, 0.80, 1.00, "BANS/OBJECTIVES", color=(0, 200, 255))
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
        "team1_kda": t1,
        "team2_kda": t2,
        "team1_gold": team1_gold,
        "team2_gold": team2_gold,
        "team1_objs": team1_objs,
        "team2_objs": team2_objs,
        "rows": per_player,  # NEW: per-player name + KDA list (top5 Blue, bottom5 Red)
    }


def read_row_values(
    img: np.ndarray,
    yband: Tuple[int, int],
    centers: Optional[List[int]],
    dbg: Optional[Debugger],
    row_label: str,
) -> List[np.ndarray]:
    h, w = img.shape[:2]
    top, bot = yband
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
                raw = ocr(cell, psm=7, allow="0123456789/ ")
                m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0"))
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
                    sec = page_tag
                    dbg.save_crop(cell, sec, key, idx, text=raw)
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


# ----------------------------- KDA-based remap (columns → roster) -----------------------------


def levenshtein(a: str, b: str) -> int:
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
        for j in range(1, db + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    return dp[da][db]


def compute_column_mapping(
    state: PartialState, cfg: ParseConfig
) -> Dict[str, List[int]]:
    """
    Returns:
      {"blue": [col_idx_for_roster0..4], "red": [col_idx_for_roster0..4]}
    If mapping fails, falls back to identity [0..4] and [5..9].
    """
    blue_map = [0, 1, 2, 3, 4]
    red_map = [5, 6, 7, 8, 9]
    if not (state.scoreboard and state.stats1 and "rows" in state.scoreboard):
        return {"blue": blue_map, "red": red_map}

    # Gather scoreboard KDA per roster player (by summoner name)
    sb_rows = state.scoreboard["rows"]  # 10 dicts with team, name, kda
    roster_blue = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    roster_red = [p for p in cfg.roster if p.team == "Red Side"][:5]

    # Fuzzy match scoreboard names → roster indexes
    sb_names = [r.get("name") for r in sb_rows]
    sb_to_roster_idx = match_names_to_roster(
        sb_names, cfg.roster
    )  # indexes into full roster
    # Build team-local index maps
    blue_sb_kdas: Dict[int, Optional[str]] = {}  # rosterIdxLocal -> KDA
    red_sb_kdas: Dict[int, Optional[str]] = {}

    # Map full-roster index to team-local (0..4)
    full_to_local: Dict[int, Tuple[str, int]] = {}
    full_idx_lookup: Dict[str, List[int]] = {"Blue Side": [], "Red Side": []}
    for i, p in enumerate(cfg.roster):
        full_idx_lookup[p.team].append(i)

    def local_index_of(full_i: int) -> Optional[Tuple[str, int]]:
        # return (team, local_idx 0..4)
        if full_i is None:
            return None
        t = cfg.roster[full_i].team
        local = [p for p in cfg.roster if p.team == t][:5]
        # find position among first 5 of that team
        target = cfg.roster[full_i]
        for j, pp in enumerate(local):
            if pp.summoner == target.summoner:
                return (t, j)
        return None

    for row_i, full_i in enumerate(sb_to_roster_idx):
        if full_i is None:
            continue
        loc = local_index_of(full_i)
        if not loc:
            continue
        team, local_j = loc
        kda = sb_rows[row_i].get("kda")
        if team == "Blue Side" and local_j < 5:
            blue_sb_kdas[local_j] = kda
        elif team == "Red Side" and local_j < 5:
            red_sb_kdas[local_j] = kda

    # Stats1 KDA strings per 10 columns
    stats_kdas = state.stats1.get("kda_str_str", [None] * 10)
    blue_cols = list(range(0, 5))
    red_cols = list(range(5, 10))

    def assign_for_team(
        team: str,
        roster5: List[PlayerMap],
        sb_kdas_map: Dict[int, Optional[str]],
        cols: List[int],
    ) -> List[int]:
        # Build cost matrix (roster index i -> column j)
        kda_target = [sb_kdas_map.get(i) for i in range(5)]
        kda_cols = [stats_kdas[c] for c in cols]
        # If scoreboard KDA missing, we still try to match best we can
        costs = [
            [levenshtein(kda_target[i] or "", kda_cols[j] or "") for j in range(5)]
            for i in range(5)
        ]
        # brute-force minimum-cost perfect matching over 5! permutations
        best_perm = None
        best_cost = 1e9
        for perm in itertools.permutations(range(5)):
            cost = sum(costs[i][perm[i]] for i in range(5))
            if cost < best_cost:
                best_cost = cost
                best_perm = perm
        if best_perm is None:
            return cols[:]  # identity fallback
        # Map roster index i -> actual column index
        return [cols[best_perm[i]] for i in range(5)]

    blue_map = assign_for_team("Blue Side", roster_blue, blue_sb_kdas, blue_cols)
    red_map = assign_for_team("Red Side", roster_red, red_sb_kdas, red_cols)

    return {"blue": blue_map, "red": red_map}


# ----------------------------- Merge -----------------------------


def to_schema(state: PartialState, cfg: ParseConfig) -> Dict[str, Any]:
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")

    meta = state.scoreboard["meta"]

    # container for 10 player-columns (raw, left→right)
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

    # === fill from stats1 ===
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

    # === fill from stats2 ===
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

    # === fill from stats3 ===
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

    # === compute column mapping (stats columns -> roster players) ===
    colmap = compute_column_mapping(state, cfg)  # {"blue":[...], "red":[...]}

    # Build teams from mapped columns
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    if cfg.team1_side == "Blue Side":
        blue_kda = state.scoreboard["team1_kda"]
        red_kda = state.scoreboard["team2_kda"]
        blue_gold = state.scoreboard["team1_gold"]
        red_gold = state.scoreboard["team2_gold"]
        blue_objs = state.scoreboard["team1_objs"]
        red_objs = state.scoreboard["team2_objs"]
    else:
        blue_kda = state.scoreboard["team2_kda"]
        red_kda = state.scoreboard["team1_kda"]
        blue_gold = state.scoreboard["team2_gold"]
        red_gold = state.scoreboard["team1_gold"]
        blue_objs = state.scoreboard["team2_objs"]
        red_objs = state.scoreboard["team1_objs"]

    def bake_team(
        name: str,
        roster5: List[PlayerMap],
        mapped_cols: List[int],
        kda_tup,
        gold,
        objs,
        bans,
    ):
        out_players = []
        for i, p in enumerate(roster5):
            col_idx = mapped_cols[i]  # which stats column belongs to this roster player
            base = col_buckets[col_idx]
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
        kda = (
            list(kda_tup)
            if all(isinstance(x, int) for x in kda_tup)
            else [None, None, None]
        )
        return {
            "name": name,
            "kills_deaths_assists": kda,
            "team_gold_earned_display": gold,
            "objectives_from_scoreboard_order": objs,
            "bans": bans,
            "players": out_players,
        }

    blue_team = bake_team(
        "Blue Side",
        blue_roster,
        colmap["blue"],
        blue_kda,
        blue_gold,
        blue_objs,
        cfg.blue_bans,
    )
    red_team = bake_team(
        "Red Side", red_roster, colmap["red"], red_kda, red_gold, red_objs, cfg.red_bans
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
