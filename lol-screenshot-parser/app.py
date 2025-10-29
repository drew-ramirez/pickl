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

import argparse, json, os, re, sys
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple
from PIL import Image
import numpy as np
import cv2
from pathlib import Path
import pytesseract
pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
# ----------------------------- Data models -----------------------------

@dataclass
class PlayerMap:
    team: str         # "Blue Side" | "Red Side"
    summoner: str
    champion: str

@dataclass
class ParseConfig:
    team1_side: str                  # which side is "TEAM 1" in screenshot header
    blue_bans: List[str]
    red_bans: List[str]
    roster: List[PlayerMap]          # 10 items: 5 Blue then 5 Red (order can be anything; we'll take first 5 per team)

@dataclass
class PartialState:
    scoreboard: Optional[Dict[str, Any]] = None
    stats1: Optional[Dict[str, Any]] = None
    stats2: Optional[Dict[str, Any]] = None
    stats3: Optional[Dict[str, Any]] = None

# -------- Debugging utilities --------
class Debugger:
    def __init__(self, img: np.ndarray, out_dir: str, name: str,
                 enabled: bool=False, dump_crops: bool=False, ocr_boxes: bool=False):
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

    def rect_pct(self, y1: float, y2: float, x1: float, x2: float, label: str, color=(0,255,255), thickness=2):
        if not self.enabled: return
        x1i,y1i = self._pt(x1,y1)
        x2i,y2i = self._pt(x2,y2)
        cv2.rectangle(self.canvas, (x1i,y1i), (x2i,y2i), color, thickness)
        cv2.putText(self.canvas, label, (x1i+4, max(y1i+16, 16)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1, cv2.LINE_AA)

    def rect_abs(self, top:int, left:int, bottom:int, right:int, label:str, color=(0,255,0), thickness=1):
        if not self.enabled: return
        cv2.rectangle(self.canvas, (left,top), (right,bottom), color, thickness)
        cv2.putText(self.canvas, label, (left+2, top+14), cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)

    def draw_cols(self, y1: float, y2: float, cols: list, row_label: str, color=(255,0,0)):
        if not self.enabled: return
        # outline the whole band
        self.rect_pct(y1, y2, 0.24, 0.985, row_label, color=(0,128,255))
        # outline each column crop box
        for i,(top,left,bottom,right) in enumerate(cols):
            self.rect_abs(top, left, bottom, right, f"{row_label}[{i}]", color=color, thickness=1)

    def save_annotated(self, suffix: str="annotated"):
        if not self.enabled: return
        out = self.root / self.name / f"{self.name}_{suffix}.png"
        cv2.imwrite(str(out), self.canvas)

    def save_crop(self, img: np.ndarray, section: str, row: str, col_idx: int, text: str=None):
        if not (self.enabled and self.dump_crops): return
        d = self.root / self.name / section / row
        d.mkdir(parents=True, exist_ok=True)
        p = d / f"c{col_idx:02d}.png"
        cv2.imwrite(str(p), img)
        if text is not None:
            with open(d / f"c{col_idx:02d}.txt", "w", encoding="utf-8") as f:
                f.write(text)

    def overlay_ocr_boxes(self, img: np.ndarray, label: str="ocr"):
        if not (self.enabled and self.ocr_boxes): 
            return
        try:
            data = pytesseract.image_to_data(
                cv2.cvtColor(img, cv2.COLOR_BGR2RGB),
                output_type=pytesseract.Output.DICT
            )
        except Exception:
            return

        n = len(data.get("level", []))
        for i in range(n):
            # conf may be '', '-1', '92.5', 92, None, etc.
            conf_raw = data.get("conf", [""] * n)[i]
            try:
                conf = float(conf_raw)
            except (ValueError, TypeError):
                conf = -1.0
            if conf < 0:
                continue

            x  = int(data.get("left",  [0]*n)[i])
            y  = int(data.get("top",   [0]*n)[i])
            w  = int(data.get("width", [0]*n)[i])
            h  = int(data.get("height",[0]*n)[i])
            cv2.rectangle(self.canvas, (x, y), (x+w, y+h), (0, 0, 255), 1)

        cv2.putText(self.canvas, f"[{label}] boxes",
                    (10, self.h - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5,
                    (0, 0, 255), 1, cv2.LINE_AA)


# ----------------------------- OCR helpers -----------------------------

def imread(fp: str) -> np.ndarray:
    img = cv2.imdecode(np.fromfile(fp, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"Failed to read image: {fp}")
    return img

def ocr(img: np.ndarray, psm=6, allow: Optional[str]=None) -> str:
    """Return plain OCR text as a string."""
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    cfg = f'--oem 3 --psm {psm}'
    if allow:
        cfg += f' -c tessedit_char_whitelist={allow}'
    return pytesseract.image_to_string(rgb, config=cfg)

def ocr_num_best(cell: np.ndarray, allow_digits="0123456789", psm=7) -> Tuple[Optional[int], str]:
    """
    Numeric OCR helper: try a few preprocess passes and return (int_or_none, raw_text).
    Use this ONLY for numeric cells. For page classification/header, use `ocr()`.
    """
    trials = []

    def _text(nimg):
        return pytesseract.image_to_string(
            cv2.cvtColor(nimg, cv2.COLOR_BGR2RGB),
            config=f'--oem 3 --psm {psm} -c tessedit_char_whitelist={allow_digits}'
        )

    # 1) as-is
    trials.append((cell, _text(cell)))
    # 2) scale up 2x
    up = cv2.resize(cell, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    trials.append((up, _text(up)))
    # 3) grayscale + adaptive threshold
    gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
    thr = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 21, 10)
    thr_bgr = cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR)
    trials.append((thr_bgr, _text(thr_bgr)))
    # 4) inverted
    inv = cv2.bitwise_not(thr_bgr)
    trials.append((inv, _text(inv)))

    best_val, best_txt = None, ""
    for _, txt in trials:
        m = re.search(r"[\d,]+", txt.replace("O","0"))
        if m:
            val = int(m.group(0).replace(",", ""))
            best_val, best_txt = val, txt
            break
    return best_val, best_txt

def extract_int(text: str) -> Optional[int]:
    if not text: return None
    m = re.search(r"[\d,]+", text.replace("O","0"))
    if not m: return None
    return int(m.group(0).replace(",", ""))

def crop(img: np.ndarray, top: int, left: int, bottom: int, right: int) -> np.ndarray:
    return img[top:bottom, left:right]

def band(img: np.ndarray, y1: float, y2: float, x1: float=0.0, x2: float=1.0) -> np.ndarray:
    h, w = img.shape[:2]
    return img[int(h*y1):int(h*y2), int(w*x1):int(w*x2)]

def split_10_columns(img: np.ndarray, y1: float, y2: float, x1: float=0.24, x2: float=0.985) -> List[Tuple[int,int,int,int]]:
    h, w = img.shape[:2]
    top = int(h*y1); bot = int(h*y2)
    L = int(w*x1); R = int(w*x2)
    cw = (R - L) // 10
    return [(top, L+i*cw, bot, L+(i+1)*cw) for i in range(10)]

def crop_rect(img: np.ndarray, rect: Tuple[int,int,int,int]) -> np.ndarray:
    top,left,bottom,right = rect
    return img[top:bottom, left:right]

# ----------------------------- Page classification -----------------------------

def header_info(img: np.ndarray) -> Dict[str, Optional[str]]:
    head = band(img, 0.0, 0.14, 0.0, 1.0)
    t = ocr(head, psm=6)
    lines = [ln.strip() for ln in t.splitlines() if ln.strip()]
    game_time = next((ln for ln in lines if re.match(r"^\d{1,2}:\d{2}$", ln)), None)
    date = next((ln for ln in lines if re.match(r"^\d{2}/\d{2}/\d{4}$", ln)), None)
    result = "Victory" if any("victory" in ln.lower() for ln in lines) else ("Defeat" if any("defeat" in ln.lower() for ln in lines) else None)
    return {"game_time": game_time, "date": date, "result_word": result}

def classify(img: np.ndarray) -> str:
    # Read a big middle band as plain text (NOT numeric OCR helper)
    mid = band(img, 0.16, 0.95, 0.0, 1.0)
    t = ocr(mid, psm=6).lower()

    if "combat" in t and "damage dealt" in t:
        return "stats1"
    if "damage taken and healed" in t:
        return "stats2"
    if "vision" in t and "income" in t:
        return "stats3"
    return "scoreboard"


# ----------------------------- Parsers -----------------------------

def parse_scoreboard(img: np.ndarray, team1_side: str, dbg: Optional[Debugger]=None) -> Dict[str, Any]:
    h, w = img.shape[:2]
    head = header_info(img)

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
    team1_objs = digits[0:6] if len(digits) >= 12 else [None]*6
    team2_objs = digits[6:12] if len(digits) >= 12 else [None]*6

    #DEBUGGING
    if dbg and dbg.enabled:
        dbg.rect_pct(0.00, 0.14, 0.00, 1.00, "HEADER", color=(0,255,255))
        dbg.rect_pct(0.20, 0.31, 0.50, 0.88, "TEAM GOLD", color=(0,200,255))
        dbg.rect_pct(0.20, 0.31, 0.12, 0.48, "TEAM K/D/A", color=(0,200,255))
        dbg.rect_pct(0.30, 0.76, 0.80, 1.00, "BANS/OBJECTIVES", color=(0,200,255))


    result_word = head.get("result_word")
    if result_word and team1_side in ("Blue Side", "Red Side"):
        winner_side = team1_side if result_word == "Victory" else ("Red Side" if team1_side == "Blue Side" else "Blue Side")
    else:
        winner_side = None

    #DEBUGGING
    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, "scoreboard")
    if dbg and dbg.enabled:
        dbg.save_annotated("scoreboard")


    return {
        "meta": {
            "result": winner_side,          # "Blue Side" | "Red Side" | None
            "map": "Summoner's Rift",
            "queue": "Custom",
            "game_time": head.get("game_time"),
            "date": head.get("date"),
            "game_id": None
        },
        "team1_kda": t1, "team2_kda": t2,
        "team1_gold": team1_gold, "team2_gold": team2_gold,
        "team1_objs": team1_objs, "team2_objs": team2_objs
    }

def parse_stats1(img: np.ndarray, dbg: Optional[Debugger]=None) -> Dict[str, Any]:
    """
    Reads COMBAT + DAMAGE DEALT page.
    Returns {"stats1": {...}} where inner dict has the per-row arrays.
    """
    out: Dict[str, List[Optional[int]]] = {}

    rows = {
        "kda_str": (0.36, 0.40, False),
        "largest_spree": (0.42, 0.455, True),
        "largest_multi": (0.465, 0.49, True),
        "cc_score": (0.51, 0.54, True),
        "tdtc": (0.585, 0.615, True),
        "phys_to_champ": (0.62, 0.65, True),
        "magic_to_champ": (0.655, 0.685, True),
        "true_to_champ": (0.690, 0.720, True),
        "total_dealt": (0.735, 0.765, True),
        "phys_dealt": (0.770, 0.800, True),
        "magic_dealt": (0.805, 0.835, True),
        "true_dealt": (0.840, 0.868, True),
    }

    for row_name, (y1, y2, isnum) in rows.items():
        rects = split_10_columns(img, y1, y2)
        if dbg and dbg.enabled:
            dbg.draw_cols(y1, y2, rects, f"stats1:{row_name}")

        if row_name == "kda_str":
            out["kda_str_str"] = []
            for idx, r in enumerate(rects):
                cell = crop_rect(img, r)
                raw = ocr(cell, psm=7, allow="0123456789/")  # STRING OCR for K/D/A
                m = re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", raw.replace("O", "0"))
                ok = m.group(0).replace(" ", "") if m else None
                out["kda_str_str"].append(ok)
                if dbg: dbg.save_crop(cell, "stats1", row_name, idx, text=raw)
        else:
            vals: List[Optional[int]] = []
            for idx, r in enumerate(rects):
                cell = crop_rect(img, r)
                # NUMERIC OCR helper — NOTE param is allow_digits, not "allow"
                val, raw = ocr_num_best(cell, allow_digits="0123456789", psm=7)
                vals.append(val)
                if dbg: dbg.save_crop(cell, "stats1", row_name, idx, text=raw)
            out[row_name] = vals

    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, "stats1")
    if dbg and dbg.enabled:
        dbg.save_annotated("stats1")

    return {"stats1": out}


def parse_stats2(img: np.ndarray, dbg: Optional[Debugger]=None) -> Dict[str, Any]:
    data: Dict[str, List[Optional[int]]] = {}
    bands = {
        "total_damage_to_turrets": (0.27, 0.31),
        "total_damage_to_objectives": (0.315, 0.35),
        "damage_healed": (0.38, 0.42),
        "damage_taken": (0.43, 0.47),
        "physical_damage_taken": (0.48, 0.515),
        "magic_damage_taken": (0.52, 0.555),
        "true_damage_taken": (0.56, 0.59),
        "self_mitigated_damage": (0.595, 0.63),
    }
    for row_name,(y1,y2) in bands.items():
        rects = split_10_columns(img, y1, y2)
        if dbg and dbg.enabled:
            dbg.draw_cols(y1, y2, rects, f"stats2:{row_name}")
        vals=[]
        for idx, r in enumerate(rects):
            cell = crop_rect(img, r)
            val, raw = ocr_num_best(cell)
            vals.append(val)
            if dbg: dbg.save_crop(cell, "stats2", row_name, idx, text=raw)
        data[row_name]=vals

    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, "stats2")
    if dbg and dbg.enabled:
        dbg.save_annotated("stats2")
    return {"stats2": data}


def parse_stats3(img: np.ndarray, dbg: Optional[Debugger]=None) -> Dict[str, Any]:
    rows = [
        ("vision_score", 0.30, 0.34),
        ("wards_placed", 0.345, 0.375),
        ("wards_destroyed", 0.38, 0.41),
        ("control_wards_purchased", 0.415, 0.445),
        ("gold_earned", 0.47, 0.50),
        ("gold_spent", 0.505, 0.535),
        ("minions_killed", 0.54, 0.57),
        ("neutral_minions_killed", 0.575, 0.605),
        ("neutral_minions_killed_in_team_jungle", 0.61, 0.64),
        ("neutral_minions_killed_in_enemy_jungle", 0.645, 0.675),
        ("towers_destroyed", 0.70, 0.73),
        ("inhibitors_destroyed", 0.735, 0.765),
    ]
    data: Dict[str, List[Optional[int]]] = {}
    for row_name,y1,y2 in rows:
        rects = split_10_columns(img, y1, y2)
        if dbg and dbg.enabled:
            dbg.draw_cols(y1, y2, rects, f"stats3:{row_name}")
        vals=[]
        for idx, r in enumerate(rects):
            cell = crop_rect(img, r)
            val, raw = ocr_num_best(cell)
            vals.append(val)
            if dbg: dbg.save_crop(cell, "stats3", row_name, idx, text=raw)
        data[row_name]=vals

    if dbg and dbg.enabled and dbg.ocr_boxes:
        dbg.overlay_ocr_boxes(img, "stats3")
    if dbg and dbg.enabled:
        dbg.save_annotated("stats3")
    return {"stats3": data}


# ----------------------------- Merge -----------------------------

def to_schema(state: PartialState, cfg: ParseConfig) -> Dict[str, Any]:
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")

    meta = state.scoreboard["meta"]

    # container for 10 players (0..4 blue, 5..9 red)
    players: List[Dict[str, Any]] = [{
        "combat": {
            "kda": None, "largest_killing_spree": None, "largest_multi_kill": None, "crowd_control_score": None
        },
        "damage_dealt": {
            "total_to_champions": None, "physical_to_champions": None, "magic_to_champions": None, "true_to_champions": None,
            "total_dealt": None, "physical_dealt": None, "magic_dealt": None, "true_dealt": None,
            "largest_critical_strike": None, "total_damage_to_turrets": None, "total_damage_to_objectives": None
        },
        "damage_taken_and_healed": {
            "damage_healed": None, "damage_taken": None, "physical_damage_taken": None, "magic_damage_taken": None, "true_damage_taken": None, "self_mitigated_damage": None
        },
        "vision": {"vision_score": None,"wards_placed": None,"wards_destroyed": None,"control_wards_purchased": None},
        "income_and_minions": {
            "gold_earned": None,"gold_spent": None,"minions_killed": None,"neutral_minions_killed": None,
            "neutral_minions_killed_in_team_jungle": None,"neutral_minions_killed_in_enemy_jungle": None
        },
        "misc": {"towers_destroyed": None,"inhibitors_destroyed": None}
    } for _ in range(10)]

    # === fill from stats1 (state.stats1 is already the INNER dict) ===
    if state.stats1:
        s1 = state.stats1  # <- KEY FIX: no ["stats1"] indexing
        # K/D/A strings
        for i, k in enumerate(s1.get("kda_str_str", [None]*10)):
            players[i]["combat"]["kda"] = k
        # numeric rows mapping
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
        }
        for key,(sect,field) in maps1.items():
            vec = s1.get(key, [None]*10)
            for i,val in enumerate(vec):
                players[i][sect][field] = val

    # === fill from stats2 (already INNER dict) ===
    if state.stats2:
        s2 = state.stats2
        for i,val in enumerate(s2.get("total_damage_to_turrets",[None]*10)):
            players[i]["damage_dealt"]["total_damage_to_turrets"]=val
        for i,val in enumerate(s2.get("total_damage_to_objectives",[None]*10)):
            players[i]["damage_dealt"]["total_damage_to_objectives"]=val
        for key in ["damage_healed","damage_taken","physical_damage_taken","magic_damage_taken","true_damage_taken","self_mitigated_damage"]:
            vec = s2.get(key,[None]*10)
            for i,val in enumerate(vec):
                players[i]["damage_taken_and_healed"][key] = val

    # === fill from stats3 (already INNER dict) ===
    if state.stats3:
        s3 = state.stats3
        for key in ["vision_score","wards_placed","wards_destroyed","control_wards_purchased"]:
            vec = s3.get(key,[None]*10)
            for i,val in enumerate(vec): players[i]["vision"][key] = val
        for key in ["gold_earned","gold_spent","minions_killed","neutral_minions_killed",
                    "neutral_minions_killed_in_team_jungle","neutral_minions_killed_in_enemy_jungle"]:
            vec = s3.get(key,[None]*10)
            for i,val in enumerate(vec): players[i]["income_and_minions"][key] = val
        for key in ["towers_destroyed","inhibitors_destroyed"]:
            vec = s3.get(key,[None]*10)
            for i,val in enumerate(vec): players[i]["misc"][key] = val

    # Build team objects from roster mapping
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster  = [p for p in cfg.roster if p.team == "Red Side"][:5]

    # determine slots by Team1 side
    if cfg.team1_side == "Blue Side":
        blue_slots = range(0,5); red_slots = range(5,10)
        blue_kda = state.scoreboard["team1_kda"]; red_kda = state.scoreboard["team2_kda"]
        blue_gold = state.scoreboard["team1_gold"]; red_gold = state.scoreboard["team2_gold"]
        blue_objs = state.scoreboard["team1_objs"]; red_objs = state.scoreboard["team2_objs"]
    else:
        blue_slots = range(5,10); red_slots = range(0,5)
        blue_kda = state.scoreboard["team2_kda"]; red_kda = state.scoreboard["team1_kda"]
        blue_gold = state.scoreboard["team2_gold"]; red_gold = state.scoreboard["team1_gold"]
        blue_objs = state.scoreboard["team2_objs"]; red_objs = state.scoreboard["team1_objs"]

    def bake_team(name: str, slots: range, roster: List[PlayerMap], kda_tup, gold, objs, bans):
        out_players = []
        for idx, slot in enumerate(slots):
            base = players[slot]
            summ = roster[idx].summoner if idx < len(roster) else f"{name} Player {idx+1}"
            champ = roster[idx].champion if idx < len(roster) else "Unknown"
            out_players.append({
                "team": name, "summoner": summ, "champion": champ,
                "combat": base["combat"],
                "damage_dealt": base["damage_dealt"],
                "damage_taken_and_healed": base["damage_taken_and_healed"],
                "vision": base["vision"],
                "income_and_minions": base["income_and_minions"],
                "misc": base["misc"],
            })
        kda = list(kda_tup) if all(isinstance(x,int) for x in kda_tup) else [None,None,None]
        return {
            "name": name,
            "kills_deaths_assists": kda,
            "team_gold_earned_display": gold,
            "objectives_from_scoreboard_order": objs,
            "bans": bans,
            "players": out_players
        }

    blue_team = bake_team("Blue Side", blue_slots, blue_roster, blue_kda, blue_gold, blue_objs, cfg.blue_bans)
    red_team  = bake_team("Red Side",  red_slots,  red_roster,  red_kda,  red_gold,  red_objs,  cfg.red_bans)

    return { "meta": meta, "teams": [blue_team, red_team] }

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
        red_bans  = cfg.get("red_bans", [])
        roster = [PlayerMap(**p) for p in cfg.get("roster", [])]

    # overrides
    if args.blue_bans: blue_bans = [b.strip() for b in args.blue_bans.split(",") if b.strip()]
    if args.red_bans:  red_bans  = [b.strip() for b in args.red_bans.split(",") if b.strip()]

    if args.roster_file:
        with open(args.roster_file, "r", encoding="utf-8") as f:
            js = json.load(f)
        roster = [PlayerMap(**p) for p in js]

    if not roster:
        raise SystemExit("Roster missing. Provide --config with 'roster' or --roster-file.")

    return ParseConfig(team1_side=team1_side, blue_bans=blue_bans, red_bans=red_bans, roster=roster)


def main():
    ap = argparse.ArgumentParser(description="Parse a folder of LoL screenshots into one JSON.")
    ap.add_argument("--images", required=True, help="Folder with the 4 screenshots (any order).")
    ap.add_argument("--config", help="JSON config with team1_side, bans, roster.")
    ap.add_argument("--team1-side", default="Blue Side", help="'Blue Side' or 'Red Side' (which is Team 1 in header).")
    ap.add_argument("--blue-bans", help="Comma list")
    ap.add_argument("--red-bans", help="Comma list")
    ap.add_argument("--roster-file", help="JSON array of {team,summoner,champion}.")
    ap.add_argument("--out", default="./output.json", help="Output JSON path.")
    ap.add_argument("--debug", action="store_true", help="Write annotated overlays.")
    ap.add_argument("--debug-dir", default="./debug", help="Where to store debug outputs.")
    ap.add_argument("--dump-crops", action="store_true", help="Save each cell crop + OCR text.")
    ap.add_argument("--ocr-boxes", action="store_true", help="Overlay Tesseract word boxes.")

    args = ap.parse_args()

    cfg = load_config(args.config, args)

    # collect images
    image_dir = Path(args.images)
    if not image_dir.exists():
        raise SystemExit(f"Images folder not found: {image_dir}")

    files = [str(p) for p in image_dir.iterdir() if p.suffix.lower() in [".png",".jpg",".jpeg",".webp"]]
    if not files:
        raise SystemExit("No image files found in folder.")

    # detect pages
    state = PartialState()
    for fp in sorted(files):
        img = imread(fp)
        kind = classify(img)
        print(f"[classify] {Path(fp).name} -> {kind}")
        dbg = Debugger(img, args.debug_dir, Path(fp).stem,
                    enabled=args.debug, dump_crops=args.dump_crops, ocr_boxes=args.ocr_boxes)

        if kind == "scoreboard" and state.scoreboard is None:
            state.scoreboard = parse_scoreboard(img, cfg.team1_side, dbg)
        elif kind == "stats1" and state.stats1 is None:
            state.stats1 = parse_stats1(img, dbg)["stats1"]   # inner dict
        elif kind == "stats2" and state.stats2 is None:
            state.stats2 = parse_stats2(img, dbg)["stats2"]
        elif kind == "stats3" and state.stats3 is None:
            state.stats3 = parse_stats3(img, dbg)["stats3"]



    missing = [k for k,v in vars(state).items() if v is None]
    if missing:
        print(f"[warn] Missing tabs: {missing}. JSON will contain nulls where unavailable.", file=sys.stderr)

    # merge & write
    merged = to_schema(state, cfg)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    print(f"[ok] Wrote {out_path.resolve()}")

if __name__ == "__main__":
    main()
