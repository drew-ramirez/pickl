"""Scoreboard-only geometry for player portraits and ban slots.

This module deliberately knows nothing about champion identities. It derives
all crops from OCR panel anchors, normalized UI bounds, and row bands.
"""

from __future__ import annotations

from typing import Iterable

import cv2
import numpy as np

from .layout import norm_text, ocr_lines_from_region
from .models import BanSlotRegion, BBox, PlayerPortraitRegion, SidePanelLayout


def _panel_labels(img: np.ndarray) -> tuple[list[BBox], bool]:
    h, _ = img.shape[:2]
    lines = ocr_lines_from_region(img, 0.58, 1.0, 0.22, 0.90, psm=6)
    strict = [
        bbox
        for text, bbox in lines
        if "bans" in norm_text(text) and "objective" in norm_text(text)
    ]
    if len(strict) >= 2:
        return sorted(strict, key=lambda item: item[0])[:2], True

    candidates = []
    for text, bbox in lines:
        tokens = set(norm_text(text).split())
        if tokens & {"ban", "bans", "objective", "objectives"}:
            candidates.append((bbox, tokens))
    candidates.sort(key=lambda item: item[0][0])
    merged: list[tuple[BBox, set[str]]] = []
    gap = max(8, int(0.015 * h))
    for bbox, tokens in candidates:
        if merged and bbox[0] <= merged[-1][0][2] + gap:
            previous, previous_tokens = merged[-1]
            merged[-1] = (
                (
                    min(previous[0], bbox[0]),
                    min(previous[1], bbox[1]),
                    max(previous[2], bbox[2]),
                    max(previous[3], bbox[3]),
                ),
                previous_tokens | tokens,
            )
        else:
            merged.append((bbox, set(tokens)))
    labels = [
        bbox
        for bbox, tokens in merged
        if tokens & {"ban", "bans"} and tokens & {"objective", "objectives"}
    ]
    if len(labels) >= 2:
        return sorted(labels, key=lambda item: item[0])[:2], False

    # Keep the parser fail-closed when OCR cannot recover the panel heading.
    # These are normalized layout bounds, not screenshot-sized coordinates.
    return [
        (int(h * 0.32), int(img.shape[1] * 0.64), int(h * 0.35), int(img.shape[1] * 0.96)),
        (int(h * 0.64), int(img.shape[1] * 0.64), int(h * 0.67), int(img.shape[1] * 0.96)),
    ], False


def locate_side_panels(img: np.ndarray) -> list[SidePanelLayout]:
    labels, direct = _panel_labels(img)
    h, w = img.shape[:2]
    out: list[SidePanelLayout] = []
    for index, label in enumerate(labels):
        top, left, bottom, right = label
        content_bottom = labels[index + 1][0] if index == 0 else int(h * 0.94)
        content = (top, int(w * 0.76), content_bottom, min(w, int(w * 0.99)))
        ban_area = (
            min(h, bottom + max(8, int(w * 0.012))),
            int(w * 0.79),
            min(h, bottom + max(8, int(w * 0.012)) + int(w * 0.10)),
            int(w * 0.985),
        )
        out.append(
            SidePanelLayout(
                position="top" if index == 0 else "bottom",
                label_bbox=label,
                content_bbox=content,
                ban_area_bbox=ban_area,
                source="detected" if direct else "recovered",
            )
        )
    return out[:2]


def _circle_candidate(
    img: np.ndarray, row: tuple[int, int], *, expected_x: int, expected_radius: int
) -> tuple[float, float, float] | None:
    top, bottom = row
    h, w = img.shape[:2]
    y_center = (top + bottom) / 2.0
    x1 = max(0, expected_x - int(w * 0.035))
    x2 = min(w, expected_x + int(w * 0.035))
    y1 = max(0, int(y_center - max(expected_radius * 1.55, (bottom - top) * 0.68)))
    y2 = min(h, int(y_center + max(expected_radius * 1.55, (bottom - top) * 0.68)))
    roi = img[y1:y2, x1:x2]
    if roi.size == 0:
        return None
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    gray = cv2.medianBlur(gray, 5)
    circles = cv2.HoughCircles(
        gray,
        cv2.HOUGH_GRADIENT,
        dp=1.1,
        minDist=max(8, int(expected_radius * 1.3)),
        param1=80,
        param2=max(8, int(expected_radius * 0.55)),
        minRadius=max(6, int(expected_radius * 0.65)),
        maxRadius=max(8, int(expected_radius * 1.35)),
    )
    if circles is None:
        return None
    candidates = []
    for x, y, radius in np.asarray(circles[0], dtype=np.float32):
        absolute_x = float(x1 + x)
        absolute_y = float(y1 + y)
        distance = abs(absolute_x - expected_x) + abs(absolute_y - y_center)
        candidates.append((distance, absolute_x, absolute_y, float(radius)))
    _, x, y, radius = min(candidates, key=lambda item: item[0])
    return x, y, radius


def locate_player_portraits(
    img: np.ndarray, row_bands: Iterable[tuple[int, int]]
) -> list[PlayerPortraitRegion]:
    rows = list(row_bands)
    h, w = img.shape[:2]
    expected_x = int(w * 0.116)
    expected_radius = max(8, int(w * 0.016))
    regions: list[PlayerPortraitRegion] = []
    for row_index, row in enumerate(rows[:10]):
        candidate = _circle_candidate(
            img, row, expected_x=expected_x, expected_radius=expected_radius
        )
        source = "detected"
        if candidate is None:
            candidate = (float(expected_x), float(sum(row) / 2.0), float(expected_radius))
            source = "recovered"
        center_x, center_y, radius = candidate
        if radius < expected_radius * 0.82:
            center_x, center_y, radius = (
                float(expected_x),
                float(center_y),
                float(expected_radius),
            )
            source = "recovered"
        half = max(8, int(round(radius * 1.14)))
        bbox = (
            max(0, int(round(center_y - half))),
            max(0, int(round(center_x - half))),
            min(h, int(round(center_y + half))),
            min(w, int(round(center_x + half))),
        )
        regions.append(
            PlayerPortraitRegion(
                row_index=row_index,
                center_x=center_x,
                center_y=center_y,
                radius=radius,
                bbox=bbox,
                source=source,
            )
        )
    return regions


def locate_ban_slots(
    img: np.ndarray, panel: SidePanelLayout
) -> list[BanSlotRegion]:
    h, w = img.shape[:2]
    size = max(16, int(w * 0.034))
    step = max(10, int(round(w * 0.060)))
    left = int(round(w * 0.817))
    top = panel.label_bbox[2] + max(4, int(round(w * 0.014))) + 2
    row_step = max(10, size - max(1, int(round(size * 0.08))))
    slots: list[BanSlotRegion] = []
    expected_boxes: list[tuple[int, int, int, int]] = []
    for row_index, count in enumerate((3, 2)):
        row_top = top + row_index * row_step
        for column in range(count):
            slot_index = len(slots)
            x = left + column * step
            expected_boxes.append(
                (
                    max(0, row_top),
                    max(0, x),
                    min(h, row_top + size),
                    min(w, x + size),
                )
            )

    area_top, area_left, area_bottom, area_right = panel.ban_area_bbox
    gray = cv2.cvtColor(img[area_top:area_bottom, area_left:area_right], cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 55, 150)
    contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    detected_boxes = []
    for contour in contours:
        x, y, width, height = cv2.boundingRect(contour)
        if not (size * 0.65 <= width <= size * 1.35):
            continue
        if not (size * 0.65 <= height <= size * 1.35):
            continue
        if not 0.72 <= width / max(height, 1) <= 1.35:
            continue
        detected_boxes.append((y + area_top, x + area_left, width, height))

    for slot_index, expected in enumerate(expected_boxes):
        expected_top, expected_left, expected_bottom, expected_right = expected
        expected_center = ((expected_top + expected_bottom) / 2, (expected_left + expected_right) / 2)
        nearby = [
            box
            for box in detected_boxes
            if abs((box[0] + box[2] / 2) - expected_center[0]) <= size * 0.45
            and abs((box[1] + box[3] / 2) - expected_center[1]) <= size * 0.45
        ]
        source = "recovered"
        if nearby:
            top_detected, left_detected, width_detected, height_detected = min(
                nearby,
                key=lambda box: abs((box[0] + box[2] / 2) - expected_center[0])
                + abs((box[1] + box[3] / 2) - expected_center[1])
                + abs(box[2] - size) * 0.3,
            )
            if width_detected < size * 0.9:
                # Edge detection sometimes returns the inner portrait frame;
                # recover the shared outer square from the panel grid anchor.
                top_detected = expected_top
                left_detected = expected_left
                width_detected = size
                height_detected = size
            bbox = (
                top_detected,
                left_detected,
                min(h, top_detected + height_detected),
                min(w, left_detected + width_detected),
            )
            source = "detected"
        else:
            bbox = expected
        slots.append(
            BanSlotRegion(
                panel_position=panel.position,
                slot_index=slot_index,
                bbox=bbox,
                source=source,
            )
        )
    return slots


def draw_geometry_debug(
    debugger, portraits: Iterable[PlayerPortraitRegion], slots: Iterable[BanSlotRegion]
) -> None:
    for region in portraits:
        top, left, bottom, right = region.bbox
        debugger.rect_abs(top, left, bottom, right, f"portrait[{region.row_index}] {region.source}")
    for slot in slots:
        top, left, bottom, right = slot.bbox
        debugger.rect_abs(
            top,
            left,
            bottom,
            right,
            f"{slot.panel_position}-ban[{slot.slot_index}] {slot.source}",
            color=(255, 128, 0),
        )
