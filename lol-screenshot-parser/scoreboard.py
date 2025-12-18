import difflib
import re
from collections import defaultdict
from typing import Any, Dict, List, Optional, Set, Tuple

import cv2
import numpy as np

from layout import (
    Debugger,
    band,
    best_line_match,
    norm_text,
    ocr_lines_from_left_gutter,
    ocr_lines_from_region,
    split_10_columns_fixed,
)
from ocr_utils import ocr, ocr_data, ocr_num_best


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
        # Expand YY --> 20YY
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
            cand = max(pool)  # team gold should hit this band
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


def read_team_row_totals(
    img: np.ndarray,
    label_bbox: Tuple[int, int, int, int],
    dbg: Optional[Debugger] = None,
    tag: str = "",
) -> Tuple[Optional[Tuple[int, int, int]], Optional[int]]:
    """Given the 'TEAM X' bbox, read KDA (left-mid) and GOLD (right) from the same row band."""
    h, w = img.shape[:2]
    top, left, bottom, right = label_bbox

    # vertical pad so we never miss the row
    ypad = max(10, int(0.02 * h))
    y1 = max(0, top - ypad)
    y2 = min(h, bottom + ypad)

    # KDA: left-mid area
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
    Read the six objective counters from a horizontal band [y1:y2, x1:x2].
    The digits sit under their icons, so we upscale the band, threshold (both polarities),
    collect digit-like contours, OCR each crop, and group detections by x-position.
    """
    roi = img[y1:y2, x1:x2]
    if roi.size == 0:
        return [None] * 6

    detections: List[Tuple[float, int]] = []
    roi_width = max(1, x2 - x1)
    for scale in (2.2, 3.0, 3.6):
        scaled = cv2.resize(roi, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        gray = cv2.cvtColor(scaled, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        for mode in ("inv", "normal"):
            if mode == "inv":
                _, thr = cv2.threshold(
                    blur, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU
                )
            else:
                _, thr = cv2.threshold(
                    blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
                )
            kernel = cv2.getStructuringElement(
                cv2.MORPH_RECT, (max(2, int(scale * 0.9)), max(2, int(scale * 0.7)))
            )
            thr = cv2.morphologyEx(thr, cv2.MORPH_CLOSE, kernel, iterations=1)
            contours, _ = cv2.findContours(
                thr, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
            )
            for cnt in contours:
                x, y, bw, bh = cv2.boundingRect(cnt)
                area = bw * bh
                if area < 25:
                    continue
                if bh < 10 or bh > scaled.shape[0] * 0.95:
                    continue
                if bw > scaled.shape[1] * 0.45:
                    continue
                digit = scaled[y : y + bh, x : x + bw]
                val, _ = ocr_num_best(digit, allow_digits="0123456789", psm=7)
                if val is None or val > 25:
                    continue
                cx = x1 + (x + bw / 2.0) / scale
                detections.append((cx, val))
            if len(detections) >= 6:
                break
        if len(detections) >= 6:
            break

    if not detections:
        return [None] * 6

    detections.sort(key=lambda t: t[0])
    groups: List[List[int]] = []
    bucket: List[int] = []
    bucket_center: Optional[float] = None
    spacing = max(8.0, 0.035 * roi_width)
    for cx, val in detections:
        if bucket and bucket_center is not None and abs(cx - bucket_center) > spacing:
            groups.append(bucket)
            bucket = [val]
            bucket_center = cx
        else:
            bucket.append(val)
            bucket_center = cx if bucket_center is None else (bucket_center + cx) / 2.0
    if bucket:
        groups.append(bucket)

    results: List[Optional[int]] = []
    for group in groups[:6]:
        if not group:
            results.append(None)
            continue
        small = [v for v in group if v <= 20]
        results.append((small or group)[0])

    while len(results) < 6:
        results.append(None)
    if len(results) > 6:
        results = results[:6]
    return results


def read_objectives_six(img: np.ndarray, dbg: Optional[Debugger] = None) -> Tuple[List[Optional[int]], List[Optional[int]]]:
    """
    Locate the two "BANS + OBJECTIVES" labels and read the six counters underneath each block.
    Returns (top_block_values, bottom_block_values).
    """
    h, w = img.shape[:2]
    lines = ocr_lines_from_region(img, 0.58, 1.0, 0.22, 0.90, psm=6)
    strict = [
        bbox
        for (text, bbox) in lines
        if "bans" in norm_text(text) and "objective" in norm_text(text)
    ]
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

    labels.sort(key=lambda b: b[0])

    def block_numbers(bbox: Tuple[int, int, int, int], label: str) -> List[Optional[int]]:
        top, left, bottom, right = bbox
        y1 = min(h - 1, bottom + max(6, int(0.008 * h)))
        y2 = min(h, y1 + max(80, int(0.25 * h)))
        band_h = max(1, y2 - y1)
        digits_y1 = min(h - 1, y1 + max(8, int(0.48 * band_h)))
        digits_y2 = min(h, digits_y1 + max(32, int(0.18 * h)))
        label_w = max(10, right - left)
        pad = max(int(0.02 * w), int(0.12 * label_w))

        span = max(int(0.10 * w), int(1.00 * label_w))
        base_left = max(0, right - span)
        base_right = min(w, right + pad + int(0.12 * w))

        #LIFE SAVER LITTLE BUMP
        nudge = int(0.14 * w)
        base_left = min(w - 12, base_left + nudge)
        base_right = min(w,      base_right + nudge)

        y_trim = int(0.10 * band_h)
        digits_y2 = max(digits_y1 + 12, digits_y2 - y_trim)

        x_ranges = [
            (base_left, base_right),
            (max(0, base_left - int(0.02 * w)), min(w, base_right + int(0.02 * w))),
            (int(w * 0.85), min(w, int(0.99 * w))),
        ]
        for attempt, (x_start, x_end) in enumerate(x_ranges):
            if x_end - x_start < 12:
                continue
            vals = _extract_vertical_six(img, x_start, x_end, digits_y1, digits_y2)
            if dbg and dbg.enabled and dbg.dump_crops:
                roi = img[digits_y1:digits_y2, x_start:x_end]
                dbg.save_crop(
                    roi,
                    "scoreboard_objectives",
                    label,
                    attempt,
                    text=f"vals={vals}",
                )
            if sum(v is not None for v in vals) >= 4 and all((v is None or v <= 20) for v in vals):
                if dbg and dbg.enabled and dbg.dump_crops:
                    dbg.save_crop(
                        img[digits_y1:digits_y2, x_start:x_end],
                        "scoreboard_objectives",
                        f"{label}_selected",
                        99,
                        text=f"vals={vals}",
                    )
                return vals
        return [None] * 6

    if len(labels) >= 2:
        top6 = block_numbers(labels[0], "top")
        bottom6 = block_numbers(labels[1], "bottom")
        return top6, bottom6

    return [None] * 6, [None] * 6


def find_best_kda_window(
    img: np.ndarray, row_bands: List[Tuple[int, int]]
) -> Tuple[int, int]:
    """
    Derive KDA x-window using one image_to_data pass:
    - OCR a wide strip over all rows
    - Gather line boxes containing K/D/A patterns
    - Take median left/right to define the window
    """
    h, w = img.shape[:2]
    if not row_bands:
        return (int(w * 0.46), int(w * 0.60))

    y1_band = max(0, min(y1 for y1, _ in row_bands) - int(0.01 * h))
    y2_band = min(h, max(y2 for _, y2 in row_bands) + int(0.01 * h))
    x1_band = int(w * 0.30)
    x2_band = int(w * 0.82)
    roi = img[y1_band:y2_band, x1_band:x2_band]

    data = ocr_data(roi, psm=6, allow="0123456789/ ")
    key_fields = ["page_num", "block_num", "par_num", "line_num"]
    grouped = defaultdict(list)
    n = len(data.get("level", []))
    for i in range(n):
        try:
            conf = float(data.get("conf", [""] * n)[i])
        except (ValueError, TypeError):
            conf = -1.0
        if conf < 0:
            continue
        key = tuple(int(data[k][i]) for k in key_fields)
        grouped[key].append(i)

    hits: List[Tuple[int, int]] = []  # (left, right)
    for _, idxs in grouped.items():
        words = [data.get("text", [""] * n)[i].strip() for i in idxs if (data.get("text", [""] * n)[i] or "").strip()]
        if not words:
            continue
        text = " ".join(words)
        if not re.search(r"\d+\s*/\s*\d+\s*/\s*\d+", text.replace("O", "0")):
            continue
        xs = [int(data.get("left", [0] * n)[i]) for i in idxs]
        ys = [int(data.get("top", [0] * n)[i]) for i in idxs]
        ws = [int(data.get("width", [0] * n)[i]) for i in idxs]
        hs = [int(data.get("height", [0] * n)[i]) for i in idxs]
        left = min(xs) + x1_band
        right = max(xs[i] + ws[i] for i in range(len(xs))) + x1_band
        ymid = (min(ys) + max(ys[i] + hs[i] for i in range(len(ys)))) // 2 + y1_band
        if any(y1 <= ymid <= y2 for y1, y2 in row_bands):
            hits.append((left, right))

    if not hits:
        return (int(w * 0.46), int(w * 0.60))

    lefts = [lr[0] for lr in hits]
    rights = [lr[1] for lr in hits]
    L = int(np.median(lefts))
    R = int(np.median(rights))
    pad = max(6, int(0.01 * w))
    L = max(0, L - pad)
    R = min(w, R + pad)
    min_width = int(0.12 * w)
    if R - L < min_width:
        delta = (min_width - (R - L)) // 2
        L = max(0, L - delta)
        R = min(w, R + delta)
    return (L, R)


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
    names: List[Optional[str]], roster: List
) -> List[Optional[int]]:
    """Return for each row index the roster index it matches (or None)."""
    from layout import norm_text  # lazy import to avoid circular import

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
