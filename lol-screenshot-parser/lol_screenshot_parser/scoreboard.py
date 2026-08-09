import difflib
import re
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from .layout import (
    Debugger,
    band,
    best_line_match,
    norm_text,
    ocr_lines_from_region,
)
from .ocr_utils import numeric_candidates, ocr, ocr_data, ocr_num_best
from .champion_recognition import ChampionRecognizer, match_to_dict
from .scoreboard_icons import (
    draw_geometry_debug,
    locate_ban_slots,
    locate_player_portraits,
    locate_side_panels,
)


def header_info_from_lines(lines: List[str]) -> Dict[str, Optional[str]]:
    """Extract scoreboard metadata from OCR lines without losing joined duration text."""
    time_pattern = re.compile(r"(?<!\d)\d{1,2}[:.]\d{2}(?!\d)")
    date_pattern = re.compile(r"(?<!\d)\d{1,2}/\d{1,2}/\d{2,4}(?!\d)")
    game_time = None
    for ln in lines:
        compact = re.sub(r"\s+", "", ln)
        match = time_pattern.search(compact)
        if match:
            game_time = match.group(0)
            break
    if game_time and "." in game_time:
        game_time = game_time.replace(".", ":")
    date_raw = None
    for ln in lines:
        compact = re.sub(r"\s+", "", ln)
        match = date_pattern.search(compact)
        if match:
            date_raw = match.group(0)
            break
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


def header_info(img: np.ndarray) -> Dict[str, Optional[str]]:
    """Read metadata from the unchanged 8%-22% scoreboard header fast path."""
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
    return header_info_from_lines(lines)


def _missing_header_fields(info: Dict[str, Optional[str]]) -> List[str]:
    return [field for field in ("result_word", "date", "game_time") if not info.get(field)]


def _merge_missing_header_fields(
    current: Dict[str, Optional[str]], recovered: Dict[str, Optional[str]]
) -> List[str]:
    filled = []
    for field in ("result_word", "date", "game_time"):
        if current.get(field) is None and recovered.get(field) is not None:
            current[field] = recovered[field]
            filled.append(field)
    return filled


def recover_header_info(
    img: np.ndarray,
    first_team_anchor: Optional[Tuple[int, int, int, int]],
) -> Tuple[Dict[str, Optional[str]], Dict[str, Any]]:
    """Run adaptive upper-left OCR only when the fixed header path misses metadata."""
    info = header_info(img)
    diagnostics: Dict[str, Any] = {
        "fast_path_complete": not _missing_header_fields(info),
        "adaptive_recovery_used": False,
        "adaptive_attempts": [],
        "recovered_fields": [],
    }
    if not _missing_header_fields(info) or first_team_anchor is None:
        return info, diagnostics

    h, w = img.shape[:2]
    anchor_top = max(1, min(h, first_team_anchor[0]))
    # The first anchor bounds the search. Keep the tab strip and team totals out
    # of the OCR crop because they cause PSM 6 to merge away the winner heading.
    header_bottom = max(1, min(anchor_top, int(anchor_top * 0.62)))
    upper_left = img[:header_bottom, : int(w * 0.62)]
    if upper_left.size == 0:
        return info, diagnostics

    diagnostics["adaptive_recovery_used"] = True

    def attempt(name: str, crop_img: np.ndarray) -> None:
        raw = ocr(crop_img, psm=6)
        diagnostics["adaptive_attempts"].append(name)
        diagnostics["recovered_fields"].extend(
            _merge_missing_header_fields(info, header_info_from_lines(raw.splitlines()))
        )

    attempt("raw_psm6", upper_left)
    if _missing_header_fields(info):
        upscaled = cv2.resize(
            upper_left, None, fx=2.4, fy=2.4, interpolation=cv2.INTER_CUBIC
        )
        attempt("upscale_psm6", upscaled)
    if _missing_header_fields(info):
        gray = cv2.cvtColor(upscaled, cv2.COLOR_BGR2GRAY)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
        _, thresholded = cv2.threshold(
            clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
        )
        thresholded_bgr = cv2.cvtColor(thresholded, cv2.COLOR_GRAY2BGR)
        attempt("clahe_otsu_psm6", thresholded_bgr)
    if _missing_header_fields(info):
        attempt("inverted_clahe_otsu_psm6", cv2.bitwise_not(thresholded_bgr))

    diagnostics["recovered_fields"] = sorted(set(diagnostics["recovered_fields"]))
    return info, diagnostics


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


def scoreboard_row_bands(
    img: np.ndarray, labels: Optional[Dict[str, Tuple[int, int, int, int]]] = None
) -> List[Tuple[int, int]]:
    """Player row bands anchored under TEAM 1 / TEAM 2 labels."""
    h, w = img.shape[:2]
    if labels and "TEAM 1" in labels and "TEAM 2" in labels:
        team1_top, _, team1_bottom, _ = labels["TEAM 1"]
        team2_top, _, team2_bottom, _ = labels["TEAM 2"]
        if team2_top > team1_bottom:
            gap = max(6, int(0.012 * h))

            top1 = min(h - 1, team1_bottom + gap)
            bot1 = max(top1 + 5, team2_top - gap)
            row_h1 = max(1, (bot1 - top1) / 5.0)

            top2 = min(h - 1, team2_bottom + gap)
            bot2 = min(h, int(max(top2 + 5, min(h * 0.94, top2 + row_h1 * 5))))
            row_h2 = max(1, (bot2 - top2) / 5.0)

            rows = []
            for i in range(5):
                y1 = int(round(top1 + i * row_h1))
                y2 = int(round(top1 + (i + 1) * row_h1))
                pad = max(1, int((y2 - y1) * 0.08))
                rows.append((max(0, y1 + pad), min(h, y2 - pad)))
            for i in range(5):
                y1 = int(round(top2 + i * row_h2))
                y2 = int(round(top2 + (i + 1) * row_h2))
                pad = max(1, int((y2 - y1) * 0.08))
                rows.append((max(0, y1 + pad), min(h, y2 - pad)))
            return rows

    """Fallback heuristic body rows split into 10."""
    top = int(h * 0.32)
    bot = int(h * 0.88)
    band_h = (bot - top) // 10
    rows = []
    for i in range(10):
        y1 = top + i * band_h + int(0.04 * band_h)
        y2 = top + (i + 1) * band_h - int(0.06 * band_h)
        rows.append((y1, y2))
    return rows


def validate_team_labels(
    img: np.ndarray, labels: Dict[str, Tuple[int, int, int, int]]
) -> Tuple[bool, str, List[Tuple[int, int]]]:
    """Require ordered TEAM anchors with enough space for both five-player blocks."""
    if "TEAM 1" not in labels or "TEAM 2" not in labels:
        return False, "both TEAM 1 and TEAM 2 anchors are required", []
    if labels["TEAM 1"] == labels["TEAM 2"]:
        return False, "TEAM anchors resolved to the same OCR box", []

    h, _ = img.shape[:2]
    team1_top, _, team1_bottom, _ = labels["TEAM 1"]
    team2_top, _, team2_bottom, _ = labels["TEAM 2"]
    if not (0 <= team1_top < team1_bottom < team2_top < team2_bottom <= h):
        return False, "TEAM anchors are not an ordered vertical pair", []

    gap = max(6, int(0.012 * h))
    first_block_height = team2_top - team1_bottom - 2 * gap
    min_row_height = max(10, int(0.018 * h))
    if first_block_height < min_row_height * 5:
        return False, "TEAM anchors do not leave room for five top player rows", []

    rows = scoreboard_row_bands(img, labels)
    if len(rows) != 10 or any(bottom <= top for top, bottom in rows):
        return False, "TEAM anchors did not produce ten positive player row bands", rows

    top_heights = [bottom - top for top, bottom in rows[:5]]
    bottom_heights = [bottom - top for top, bottom in rows[5:]]
    if min(bottom_heights) < max(6, int(np.median(top_heights) * 0.65)):
        return False, "the lower player block is clipped or incomplete", rows
    return True, "ordered anchors support ten player rows", rows


def find_team_labels(img: np.ndarray) -> Dict[str, Tuple[int, int, int, int]]:
    """Find 'TEAM 1' and 'TEAM 2' label boxes."""
    h, _ = img.shape[:2]
    # The team labels live in the left gutter.  Searching a wide row region
    # first can merge a label with adjacent scoreboard text and return a box
    # at the first player row.  The narrow gutter search also works when the
    # post-game header has been cropped away and TEAM 1 is near the top edge.
    gutter_lines = ocr_lines_from_region(img, 0.0, 0.22, 0.0, 0.95, psm=6)
    labels: Dict[str, Tuple[int, int, int, int]] = {}
    for text, bbox in gutter_lines:
        normalized = norm_text(text).replace(" ", "")
        if normalized.startswith("team1"):
            previous = labels.get("TEAM 1")
            if previous is None or (bbox[2] - bbox[0]) < (previous[2] - previous[0]):
                labels["TEAM 1"] = bbox
        elif normalized.startswith("team2"):
            previous = labels.get("TEAM 2")
            if previous is None or (bbox[2] - bbox[0]) < (previous[2] - previous[0]):
                labels["TEAM 2"] = bbox
    if validate_team_labels(img, labels)[0]:
        return labels

    body_lines = ocr_lines_from_region(img, 0.0, 0.62, 0.0, 0.95, psm=6)
    for text, bbox in body_lines:
        normalized = norm_text(text).replace(" ", "")
        if normalized.startswith("team1") and "TEAM 1" not in labels:
            labels["TEAM 1"] = bbox
        elif normalized.startswith("team2") and "TEAM 2" not in labels:
            labels["TEAM 2"] = bbox
    if validate_team_labels(img, labels)[0]:
        return labels

    search_windows = [
        (0.0, 0.62, 0.24, 0.45, 6),
        (0.0, 0.62, 0.42, 0.78, 6),
        (0.0, 0.62, 0.0, 0.48, 6),
        (0.0, 0.62, 0.34, 0.88, 6),
        (0.0, 0.62, 0.0, 0.94, 7),
    ]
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
                if match[1] not in labels.values():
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
        if validate_team_labels(img, labels)[0]:
            break
    if not validate_team_labels(img, labels)[0]:
        candidates.sort(key=lambda item: item[0][0])
        if candidates:
            labels["TEAM 1"] = candidates[0][0]
        if len(candidates) > 1:
            labels["TEAM 2"] = candidates[1][0]
    return labels


def _best_gold_from_band(
    img: np.ndarray,
    y1: int,
    y2: int,
    dbg: Optional[Debugger] = None,
    tag: str = "",
) -> Optional[int]:
    """Single OCR over a wide band; pick the largest plausible team gold."""
    h, w = img.shape[:2]
    x1, x2 = int(w * 0.30), int(w * 0.82)
    roi = img[y1:y2, x1:x2]
    data = ocr_data(roi, psm=6, allow="0123456789,")
    nums: List[int] = []
    n = len(data.get("text", []))
    for i in range(n):
        raw = (data.get("text", [""] * n)[i] or "").strip()
        if not raw:
            continue
        cleaned = raw.replace(" ", "").replace(".", ",").replace("O", "0")
        matches = re.findall(r"\d{1,3}(?:,\d{3})+|\d{4,8}", cleaned)
        for m in matches:
            digits = m.replace(",", "")
            if not digits:
                continue
            try:
                val = int(digits)
            except ValueError:
                continue
            nums.append(val)
    if not nums:
        val, _ = ocr_num_best(roi, allow_digits="0123456789,", psm=7)
        if val is not None:
            nums.append(val)
    best = max(nums) if nums else None
    if dbg and dbg.enabled and dbg.dump_crops:
        dbg.save_crop(
            roi,
            "scoreboard_totals",
            f"{tag}_band",
            0,
            text=f"nums={nums}\nbest={best}",
        )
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
    for attempt, (kx1p, kx2p) in enumerate([(0.10, 0.45), (0.12, 0.48), (0.18, 0.52)]):
        kx1, kx2 = int(w * kx1p), int(w * kx2p)
        kroi = img[y1:y2, kx1:kx2]
        kda_candidate, ktxt = _read_kda_triplet(kroi, max_component=250)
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
        if kda_candidate:
            kda = kda_candidate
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


def _read_kda_triplet(
    roi: np.ndarray, *, max_component: int = 60
) -> Tuple[Optional[Tuple[int, int, int]], str]:
    trials = [roi]
    for scale in (2, 3):
        up = cv2.resize(roi, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        trials.append(up)
        gray = cv2.cvtColor(up, cv2.COLOR_BGR2GRAY)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
        _, thr = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        trials.append(cv2.cvtColor(thr, cv2.COLOR_GRAY2BGR))

    last_raw = ""
    candidates: Dict[Tuple[int, int, int], int] = {}
    for trial in trials:
        for psm in (7, 6):
            raw = ocr(trial, psm=psm, allow="0123456789/ ")
            last_raw = raw
            for match in re.finditer(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", raw.replace("O", "0")):
                values = tuple(map(int, match.groups()))
                if all(v <= max_component for v in values):
                    candidates[values] = candidates.get(values, 0) + 1
    if not candidates:
        return None, last_raw
    best = sorted(candidates.items(), key=lambda item: (item[1], sum(item[0])), reverse=True)[0]
    return best[0], last_raw


ObjectiveComponent = Tuple[int, int, int, int, float]
ObjectiveRow = Tuple[int, int, int]


def _objective_mask(roi: np.ndarray) -> np.ndarray:
    if roi.size == 0:
        return np.zeros((0, 0), dtype=np.uint8)
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    mask = ((hsv[:, :, 2] > 130) & (hsv[:, :, 1] < 135)).astype(np.uint8) * 255
    return mask


def _objective_row_groups(
    img: np.ndarray, x1: int, x2: int, y1: int, y2: int
) -> List[ObjectiveRow]:
    roi = img[y1:y2, x1:x2]
    if roi.size == 0:
        return []
    mask = _objective_mask(roi)
    counts = (mask > 0).sum(axis=1)
    min_count = max(2, int((x2 - x1) * 0.02))
    groups: List[ObjectiveRow] = []
    start: Optional[int] = None
    for idx, count in enumerate(counts):
        if count >= min_count and start is None:
            start = idx
        elif count < min_count and start is not None:
            total = int(counts[start:idx].sum())
            groups.append((start + y1, idx - 1 + y1, total))
            start = None
    if start is not None:
        groups.append((start + y1, len(counts) - 1 + y1, int(counts[start:].sum())))

    min_height = max(5, int(img.shape[0] * 0.006))
    groups = [group for group in groups if group[1] - group[0] + 1 >= min_height]
    if not groups:
        return []

    merged: List[ObjectiveRow] = []
    gap = max(3, int(img.shape[0] * 0.004))
    for top, bottom, total in groups:
        if merged and top - merged[-1][1] <= gap:
            prev_top, prev_bottom, prev_total = merged[-1]
            merged[-1] = (prev_top, max(prev_bottom, bottom), prev_total + total)
        else:
            merged.append((top, bottom, total))
    return merged


def _objective_components(
    img: np.ndarray, x1: int, x2: int, y1: int, y2: int
) -> List[ObjectiveComponent]:
    roi = img[max(0, y1) : min(img.shape[0], y2), max(0, x1) : min(img.shape[1], x2)]
    if roi.size == 0:
        return []
    mask = _objective_mask(roi)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    comps: List[ObjectiveComponent] = []
    for contour in contours:
        x, y, width, height = cv2.boundingRect(contour)
        area = float(cv2.contourArea(contour))
        if height < 4 or width < 2 or area < 4:
            continue
        comps.append((y + y1, x + x1, y + y1 + height, x + x1 + width, area))
    return sorted(comps, key=lambda box: (box[1], box[0]))


def _cluster_component_centers(
    boxes: List[ObjectiveComponent], x_span: int
) -> List[Tuple[float, float]]:
    if not boxes:
        return []
    max_gap = max(8.0, x_span * 0.06)
    clusters: List[List[ObjectiveComponent]] = []
    for box in sorted(boxes, key=lambda item: (item[1] + item[3]) / 2.0):
        center = (box[1] + box[3]) / 2.0
        if clusters:
            prev = clusters[-1][-1]
            prev_center = (prev[1] + prev[3]) / 2.0
            if center - prev_center <= max_gap:
                clusters[-1].append(box)
                continue
        clusters.append([box])

    out: List[Tuple[float, float]] = []
    for cluster in clusters:
        total_area = sum(box[4] for box in cluster) or 1.0
        center = sum(((box[1] + box[3]) / 2.0) * box[4] for box in cluster) / total_area
        out.append((center, total_area))
    return out


def _choose_six_centers(boxes: List[ObjectiveComponent], x_span: int) -> List[float]:
    clusters = _cluster_component_centers(boxes, x_span)
    if len(clusters) > 6:
        clusters = sorted(clusters, key=lambda item: item[1], reverse=True)[:6]
    if len(clusters) != 6:
        return []
    return sorted(center for center, _ in clusters)


def _slot_bounds(centers: List[float], x1: int, x2: int) -> List[Tuple[int, int]]:
    if len(centers) != 6:
        return []
    bounds: List[Tuple[int, int]] = []
    for idx, center in enumerate(centers):
        if idx == 0:
            left = center - (centers[1] - center) / 2.0
        else:
            left = (centers[idx - 1] + center) / 2.0
        if idx == len(centers) - 1:
            right = center + (center - centers[idx - 1]) / 2.0
        else:
            right = (center + centers[idx + 1]) / 2.0
        bounds.append((max(x1, int(left)), min(x2, int(right))))
    return bounds


def _candidate_from_text(raw: str, max_value: int) -> Optional[int]:
    candidates = numeric_candidates(raw, max_digits=2)
    if len(candidates) != 1:
        return None
    value = candidates[0][0]
    if 0 <= value <= max_value:
        return value
    return None


def _upscale_for_objective_ocr(crop_img: np.ndarray) -> np.ndarray:
    height, width = crop_img.shape[:2]
    scale = 3 if max(height, width) < 28 else 2
    return cv2.resize(crop_img, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)


def _read_objective_slot(
    img: np.ndarray, boxes: List[ObjectiveComponent], *, max_value: int = 25
) -> Tuple[Optional[int], str]:
    if not boxes:
        return None, "no-components"

    h, w = img.shape[:2]
    pad = 2
    top = max(0, min(box[0] for box in boxes) - pad)
    left = max(0, min(box[1] for box in boxes) - pad)
    bottom = min(h, max(box[2] for box in boxes) + pad)
    right = min(w, max(box[3] for box in boxes) + pad)
    crop_img = img[top:bottom, left:right]
    if crop_img.size == 0:
        return None, "empty-crop"

    raws: List[str] = []
    psm_order = (10, 7) if len(boxes) == 1 else (7, 10)
    for trial in (crop_img, _upscale_for_objective_ocr(crop_img)):
        for psm in psm_order:
            raw = ocr(trial, psm=psm, allow="0123456789").strip()
            raws.append(f"psm{psm}:{raw}")
            value = _candidate_from_text(raw, max_value)
            if value is not None:
                return value, "\n".join(raws)

    digit_text: List[str] = []
    for box in sorted(boxes, key=lambda item: item[1]):
        top = max(0, box[0] - pad)
        left = max(0, box[1] - pad)
        bottom = min(h, box[2] + pad)
        right = min(w, box[3] + pad)
        component_crop = _upscale_for_objective_ocr(img[top:bottom, left:right])
        raw = ocr(component_crop, psm=10, allow="0123456789").strip()
        raws.append(f"component:{raw}")
        value = _candidate_from_text(raw, 9)
        if value is None:
            digit_text = []
            break
        digit_text.append(str(value))

    if digit_text:
        value = int("".join(digit_text))
        if value <= max_value:
            return value, "\n".join(raws)
    return None, "\n".join(raws)


def read_objectives_six(img: np.ndarray, dbg: Optional[Debugger] = None) -> Tuple[List[Optional[int]], List[Optional[int]]]:
    """
    Locate the two "BANS + OBJECTIVES" labels and read the six counters underneath each block.
    Returns (top_block_values, bottom_block_values).
    """
    h, w = img.shape[:2]
    # The icon localizer owns the panel heading OCR so objective counters and
    # ban slots share one normalized side-panel geometry source.
    labels = [panel.label_bbox for panel in locate_side_panels(img)]

    block_gap = None
    if len(labels) >= 2:
        block_gap = max(1, labels[1][0] - labels[0][2])

    def block_numbers(
        bbox: Tuple[int, int, int, int], label: str, next_top: Optional[int]
    ) -> List[Optional[int]]:
        _, _, bottom, right = bbox
        gap = block_gap or max(80, int(0.28 * h))
        y1 = min(h - 1, bottom + max(4, int(0.18 * gap)))
        if next_top is not None:
            y2 = max(y1 + 12, min(h, next_top - max(4, int(0.04 * gap))))
        else:
            y2 = min(h, bottom + int(0.82 * gap))
        x2 = min(w, max(right + int(0.025 * w), int(0.96 * w)))
        x1 = max(0, x2 - max(int(0.18 * w), 120))

        rows = _objective_row_groups(img, x1, x2, y1, y2)
        if len(rows) < 2:
            if dbg and dbg.enabled and dbg.dump_crops:
                dbg.save_crop(
                    img[y1:y2, x1:x2],
                    "scoreboard_objectives",
                    label,
                    0,
                    text=f"rows={rows}\nvals={[None] * 6}",
                )
            return [None] * 6

        icon_row, digit_row = rows[-2], rows[-1]
        icon_boxes = _objective_components(
            img, x1, x2, icon_row[0] - 2, icon_row[1] + 3
        )
        centers = _choose_six_centers(icon_boxes, x2 - x1)
        if len(centers) != 6:
            digit_centers = _choose_six_centers(
                _objective_components(img, x1, x2, digit_row[0] - 2, digit_row[1] + 3),
                x2 - x1,
            )
            centers = digit_centers

        bounds = _slot_bounds(centers, x1, x2)
        if len(bounds) != 6:
            return [None] * 6

        digit_boxes = _objective_components(
            img, x1, x2, digit_row[0] - 2, digit_row[1] + 3
        )
        per_slot: List[List[ObjectiveComponent]] = [[] for _ in range(6)]
        for box in digit_boxes:
            center = (box[1] + box[3]) / 2.0
            for idx, (left, slot_right) in enumerate(bounds):
                if left <= center <= slot_right:
                    per_slot[idx].append(box)
                    break

        values: List[Optional[int]] = []
        raw_lines: List[str] = []
        for idx, boxes in enumerate(per_slot):
            value, raw = _read_objective_slot(img, boxes)
            values.append(value)
            raw_lines.append(f"slot{idx}:{raw}")

        if dbg and dbg.enabled and dbg.dump_crops:
            roi = img[digit_row[0] : digit_row[1] + 1, x1:x2]
            dbg.save_crop(
                roi,
                "scoreboard_objectives",
                label,
                0,
                text=(
                    f"x=({x1},{x2}) rows={rows}\n"
                    f"centers={[round(c, 1) for c in centers]}\n"
                    f"bounds={bounds}\nvals={values}\n" + "\n".join(raw_lines)
                ),
            )

        if all(value is not None for value in values):
            return values
        return [None] * 6

    if len(labels) >= 2:
        top6 = block_numbers(labels[0], "top", labels[1][0])
        bottom6 = block_numbers(labels[1], "bottom", None)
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
    h, w = img.shape[:2]
    for i, (y1, y2) in enumerate(row_bands):
        windows = [
            (int(w * 0.48), int(w * 0.64)),
            (max(0, x1 - int(w * 0.01)), min(w, x2 + int(w * 0.03))),
            (int(w * 0.45), int(w * 0.62)),
        ]
        found = None
        for wx1, wx2 in windows:
            cell = img[max(0, y1 - 2) : min(h, y2 + 2), wx1:wx2]
            kda, _ = _read_kda_triplet(cell, max_component=60)
            if kda is not None:
                found = f"{kda[0]}/{kda[1]}/{kda[2]}"
                break
        kdastrs.append(found)
    return kdastrs


def read_scoreboard_name_observations(
    img: np.ndarray, row_bands: List[Tuple[int, int]], dbg: Optional[Debugger] = None
) -> List[Dict[str, Any]]:
    """Read player names while retaining confidence and source geometry.

    Confidence is the character-weighted mean of Tesseract word confidence,
    which prevents a short high-confidence token from masking a weak name.
    """
    h, w = img.shape[:2]
    x1, x2 = int(w * 0.07), int(w * 0.27)
    observations: List[Dict[str, Any]] = []
    for index, (y1, y2) in enumerate(row_bands):
        cell = img[y1:y2, x1:x2]
        raw = ocr(cell, psm=7)
        data = ocr_data(cell, psm=7)
        words: List[str] = []
        weighted_confidence = 0.0
        character_count = 0
        for word_index, text in enumerate(data.get("text", [])):
            word = str(text or "").strip()
            if not word:
                continue
            words.append(word)
            try:
                confidence = float(data.get("conf", [])[word_index])
            except (TypeError, ValueError, IndexError):
                confidence = -1.0
            if confidence >= 0:
                weight = len(word)
                weighted_confidence += confidence * weight
                character_count += weight
        toks = re.findall(r"[A-Za-z0-9][A-Za-z0-9\s_]*", raw)
        name = max((t.strip() for t in toks), key=lambda s: len(s), default=None)
        confidence = (
            round(weighted_confidence / character_count, 2)
            if character_count
            else None
        )
        status = "empty" if not name else "accepted" if confidence is not None and confidence >= 90 else "review"
        observation = {
            "raw": raw,
            "value": name,
            "normalized": norm_text(name) if name else "",
            "confidence": confidence,
            "status": status,
            "bbox": [y1, x1, y2, x2],
        }
        observations.append(observation)
        if dbg and dbg.enabled and dbg.dump_crops:
            dbg.save_crop(
                cell,
                "scoreboard_names",
                "name",
                index,
                text=repr(observation),
            )
    return observations


def read_scoreboard_names(
    img: np.ndarray, row_bands: List[Tuple[int, int]], dbg: Optional[Debugger] = None
) -> List[Optional[str]]:
    return [
        observation["value"]
        for observation in read_scoreboard_name_observations(img, row_bands, dbg)
    ]


def read_scoreboard_cs_gold(
    img: np.ndarray, row_bands: List[Tuple[int, int]], dbg: Optional[Debugger] = None
) -> Tuple[List[Optional[int]], List[Optional[int]]]:
    h, w = img.shape[:2]
    cs_values: List[Optional[int]] = []
    gold_values: List[Optional[int]] = []
    for y1, y2 in row_bands:
        yy1 = max(0, y1 - 2)
        yy2 = min(h, y2 + 2)
        cs_cell = img[yy1:yy2, int(w * 0.60) : int(w * 0.67)]
        gold_cell = img[yy1:yy2, int(w * 0.66) : int(w * 0.76)]
        cs_val, _ = ocr_num_best(cs_cell, allow_digits="0123456789,", psm=7)
        gold_val, _ = ocr_num_best(gold_cell, allow_digits="0123456789,", psm=7)
        cs_values.append(cs_val)
        gold_values.append(gold_val)
    return cs_values, gold_values


def match_names_to_roster(
    names: List[Optional[str]], roster: List
) -> List[Optional[int]]:
    """Return for each row index the roster index it matches (or None)."""
    from .layout import norm_text  # lazy import to avoid circular import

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
    img: np.ndarray,
    team1_side: Optional[str] = None,
    dbg: Optional[Debugger] = None,
    champion_recognizer: Optional[ChampionRecognizer] = None,
) -> Dict[str, Any]:
    h, w = img.shape[:2]
    labels = find_team_labels(img)
    anchors_valid, anchor_reason, anchored_rows = validate_team_labels(img, labels)
    usable_labels = labels if anchors_valid else {}

    # Detect and validate anchors before using their position for adaptive header OCR.
    head, header_diagnostics = recover_header_info(
        img, usable_labels.get("TEAM 1")
    )

    # Anchored totals via TEAM 1 / TEAM 2
    team1_kda = team2_kda = (None, None, None)
    team1_gold = team2_gold = None
    if "TEAM 1" in usable_labels:
        team1_kda, team1_gold = read_team_row_totals(
            img, usable_labels["TEAM 1"], dbg=dbg, tag="team1"
        )
    if "TEAM 2" in usable_labels:
        team2_kda, team2_gold = read_team_row_totals(
            img, usable_labels["TEAM 2"], dbg=dbg, tag="team2"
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
            if not re.fullmatch(r"\d{1,3}(?:,\d{3})+|\d{4,8}", cleaned):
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
                for n in re.findall(r"\d{2,3},?\d{0,5}", gold_text.replace(".", ","))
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
    rows = anchored_rows if anchors_valid else scoreboard_row_bands(img)
    kx1, kx2 = find_best_kda_window(img, rows)
    kdastrs = read_scoreboard_kdas(img, rows, kx1, kx2, dbg)
    name_observations = read_scoreboard_name_observations(img, rows, dbg)
    names = [observation["value"] for observation in name_observations]
    cs_values, gold_values = read_scoreboard_cs_gold(img, rows, dbg)

    visual_recognition: Dict[str, Any] = {
        "catalog_version": champion_recognizer.catalog.version
        if champion_recognizer is not None
        else None,
        "catalog_id": champion_recognizer.catalog.catalog_id
        if champion_recognizer is not None
        else None,
        "roster_hash": champion_recognizer.catalog.roster_hash
        if champion_recognizer is not None
        else None,
        "recognizer_profile": champion_recognizer.profile_id
        if champion_recognizer is not None
        else None,
        "recognizer_profile_hash": champion_recognizer.profile_hash
        if champion_recognizer is not None
        else None,
        "calibration_id": champion_recognizer.catalog.calibration_id
        if champion_recognizer is not None
        else None,
        "catalog_display_names": [],
        "player_regions": [],
        "top_ban_regions": [],
        "bottom_ban_regions": [],
        "player_matches": [],
        "top_bans": [],
        "bottom_bans": [],
    }
    if champion_recognizer is not None:
        portrait_regions = locate_player_portraits(img, rows)
        panels = locate_side_panels(img)
        top_slots = locate_ban_slots(img, panels[0]) if panels else []
        bottom_slots = locate_ban_slots(img, panels[1]) if len(panels) > 1 else []
        player_matches = [
            champion_recognizer.recognize_region(img, region, kind="player")
            for region in portrait_regions
        ]
        top_ban_matches = [
            champion_recognizer.recognize_region(img, slot, kind="ban") for slot in top_slots
        ]
        bottom_ban_matches = [
            champion_recognizer.recognize_region(img, slot, kind="ban")
            for slot in bottom_slots
        ]
        visual_recognition.update(
            {
                "catalog_display_names": list(champion_recognizer.catalog.display_names),
                "player_regions": [region.__dict__ for region in portrait_regions],
                "top_ban_regions": [slot.__dict__ for slot in top_slots],
                "bottom_ban_regions": [slot.__dict__ for slot in bottom_slots],
                "player_matches": [match_to_dict(match) for match in player_matches],
                "top_bans": [match_to_dict(match) for match in top_ban_matches],
                "bottom_bans": [match_to_dict(match) for match in bottom_ban_matches],
            }
        )
        if dbg and dbg.enabled and dbg.dump_crops:
            def save_icon_crop(section: str, index: int, bbox: tuple[int, int, int, int], match: Any) -> None:
                top, left, bottom, right = bbox
                raw = img[max(0, top) : min(img.shape[0], bottom), max(0, left) : min(img.shape[1], right)]
                dbg.save_crop(
                    raw,
                    "champion_slots",
                    section,
                    index,
                    text=repr(match_to_dict(match)),
                )

            for index, (region, match) in enumerate(zip(portrait_regions, player_matches)):
                save_icon_crop("players", index, region.bbox, match)
            for index, (slot, match) in enumerate(zip(top_slots, top_ban_matches)):
                save_icon_crop("top_bans", index, slot.bbox, match)
            for index, (slot, match) in enumerate(zip(bottom_slots, bottom_ban_matches)):
                save_icon_crop("bottom_bans", index, slot.bbox, match)
        if dbg and dbg.enabled:
            draw_geometry_debug(dbg, portrait_regions, [*top_slots, *bottom_slots])

    # Assign top/bottom to sides based on team1_side
    top_side = team1_side if team1_side in ("Blue Side", "Red Side") else None
    bottom_side = (
        "Blue Side" if top_side == "Red Side" else "Red Side"
        if top_side == "Blue Side"
        else None
    )
    per_player = []
    for i in range(10):
        team = top_side if i < 5 else bottom_side
        per_player.append(
            {
                "row": i,
                "team": team,
                "physical_team": "team1" if i < 5 else "team2",
                "physical_slot": i % 5,
                "name": names[i],
                "name_observation": name_observations[i],
                "kda": kdastrs[i],
                "cs": cs_values[i],
                "gold": gold_values[i],
                "champion_match": visual_recognition["player_matches"][i]
                if i < len(visual_recognition["player_matches"])
                else None,
            }
        )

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

    winner_physical_team = (
        "team1" if result_word == "Victory" else "team2"
        if result_word == "Defeat"
        else None
    )

    # Map team1/team2 to actual Blue/Red only when orientation is explicit.
    if team1_side == "Blue Side":
        blue_kda, red_kda = team1_kda, team2_kda
        blue_gold, red_gold = team1_gold, team2_gold
        blue_objs, red_objs = top6, bot6
    elif team1_side == "Red Side":
        blue_kda, red_kda = team2_kda, team1_kda
        blue_gold, red_gold = team2_gold, team1_gold
        blue_objs, red_objs = bot6, top6
    else:
        blue_kda = red_kda = (None, None, None)
        blue_gold = red_gold = None
        blue_objs = red_objs = [None] * 6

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
            "result_word": result_word,
        },
        "result_word": result_word,
        "winner_physical_team": winner_physical_team,
        "team1_kda": team1_kda,
        "team2_kda": team2_kda,
        "team1_gold": team1_gold,
        "team2_gold": team2_gold,
        # Physical observations are always top TEAM 1 then bottom TEAM 2.
        "team1_objectives": top6,
        "team2_objectives": bot6,
        # Compatibility fields retain their historical side-aware behavior.
        "team1_objs": top6 if team1_side == "Blue Side" else bot6,
        "team2_objs": bot6 if team1_side == "Blue Side" else top6,
        "rows": per_player,
        "top_side": top_side,
        "bottom_side": bottom_side,
        "blue_totals": {"kda": blue_kda, "gold": blue_gold, "objs": blue_objs},
        "red_totals": {"kda": red_kda, "gold": red_gold, "objs": red_objs},
        "visual_recognition": visual_recognition,
        "_diagnostics": {
            "team_anchors": {
                "valid": anchors_valid,
                "reason": anchor_reason,
                "labels": {key: list(value) for key, value in labels.items()},
            },
            "player_layout": {
                "complete": anchors_valid and len(rows) == 10,
                "row_count": len(rows) if anchors_valid else 0,
                "source": "team_anchors" if anchors_valid else "fixed_fallback",
            },
            "header": header_diagnostics,
            "visual_recognition": visual_recognition,
        },
    }
