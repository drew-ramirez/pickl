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
) -> tuple[float, float, float, float] | None:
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
    edges = cv2.Canny(gray, 45, 130)
    for x, y, radius in np.asarray(circles[0], dtype=np.float32):
        absolute_x = float(x1 + x)
        absolute_y = float(y1 + y)
        distance = abs(absolute_x - expected_x) + abs(absolute_y - y_center)
        ring_y, ring_x = np.mgrid[
            max(0, int(round(y - radius * 1.15))) : min(edges.shape[0], int(round(y + radius * 1.15)) + 1),
            max(0, int(round(x - radius * 1.15))) : min(edges.shape[1], int(round(x + radius * 1.15)) + 1),
        ]
        ring_distance = np.sqrt((ring_x - x) ** 2 + (ring_y - y) ** 2)
        annulus = (ring_distance >= radius * 0.88) & (ring_distance <= radius * 1.12)
        support = float(edges[ring_y, ring_x][annulus].mean() / 255.0) if annulus.any() else 0.0
        candidates.append((distance - support * expected_radius * 2.0, absolute_x, absolute_y, float(radius), support))
    _, x, y, radius, support = min(candidates, key=lambda item: item[0])
    return x, y, radius, support


def locate_player_portraits(
    img: np.ndarray, row_bands: Iterable[tuple[int, int]]
) -> list[PlayerPortraitRegion]:
    rows = list(row_bands)
    h, w = img.shape[:2]
    expected_x = int(w * 0.116)
    expected_radius = max(8, int(w * 0.016))
    local_candidates = [
        _circle_candidate(img, row, expected_x=expected_x, expected_radius=expected_radius)
        for row in rows[:10]
    ]
    usable = [candidate for candidate in local_candidates if candidate is not None]
    shared_x = float(np.median([candidate[0] for candidate in usable])) if usable else float(expected_x)
    shared_radius = float(np.median([candidate[2] for candidate in usable])) if usable else float(expected_radius)
    shared_radius = max(expected_radius * 0.78, min(expected_radius * 1.30, shared_radius))
    regions: list[PlayerPortraitRegion] = []
    for row_index, row in enumerate(rows[:10]):
        candidate = local_candidates[row_index]
        row_center = float(sum(row) / 2.0)
        if candidate is None:
            local_x, local_y, local_radius, support = (
                float(expected_x), row_center, shared_radius, 0.0
            )
            source = "recovered"
        else:
            local_x, local_y, local_radius, support = candidate
            source = "detected"
        residual = float(
            np.hypot(local_x - shared_x, (local_y - row_center)) / max(shared_radius, 1.0)
        )
        # A candidate is useful only if it agrees with the robust ten-row
        # stack.  The shared model still recovers the row when it does not.
        if residual > 0.55 or local_radius < expected_radius * 0.72:
            source = "recovered"
        shared_y = row_center + (local_y - row_center if source == "detected" else 0.0)
        quality = min(1.0, max(0.0, support * 2.5))
        quality *= max(0.0, 1.0 - min(residual, 1.0) * 0.55)
        if source == "recovered":
            quality = min(quality, 0.56)
        half = max(8, int(round(shared_radius * 1.14)))
        bbox = (
            max(0, int(round(shared_y - half))),
            max(0, int(round(shared_x - half))),
            min(h, int(round(shared_y + half))),
            min(w, int(round(shared_x + half))),
        )
        regions.append(
            PlayerPortraitRegion(
                row_index=row_index,
                center_x=shared_x,
                center_y=shared_y,
                radius=shared_radius,
                bbox=bbox,
                source=source,
                geometry_family="shared" if source == "detected" else "fallback",
                geometry_quality=quality,
                annular_support=float(support),
                residual=residual,
                native_diameter=2.0 * shared_radius,
                clipped=bool(bbox[0] == 0 or bbox[1] == 0 or bbox[2] == h or bbox[3] == w),
                local_center_x=float(local_x),
                local_center_y=float(local_y),
                local_radius=float(local_radius),
                shared_center_x=shared_x,
                shared_center_y=shared_y,
                shared_radius=shared_radius,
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
    normalized_boxes = list(expected_boxes)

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

    # Fit a panel-local grid from all available contour centers.  The fit is
    # deliberately only a correction to the normalized slot prior; it cannot
    # change slot ordering or turn an empty slot into a detection.
    if len(detected_boxes) >= 3:
        expected_centers = np.asarray(
            [[(box[1] + box[3]) / 2.0, (box[0] + box[2]) / 2.0] for box in expected_boxes],
            dtype=np.float32,
        )
        detected_centers = np.asarray(
            [[box[1] + box[3] / 2.0, box[0] + box[2] / 2.0] for box in detected_boxes],
            dtype=np.float32,
        )
        assignments = np.argmin(
            np.linalg.norm(expected_centers[:, None, :] - detected_centers[None, :, :], axis=2),
            axis=0,
        )
        offsets = detected_centers - expected_centers[assignments]
        dx = float(np.median(offsets[:, 0]))
        dy = float(np.median(offsets[:, 1]))
        expected_boxes = [
            (
                max(0, int(round(box[0] + dy))),
                max(0, int(round(box[1] + dx))),
                min(h, int(round(box[2] + dy))),
                min(w, int(round(box[3] + dx))),
            )
            for box in expected_boxes
        ]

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
        grid_x = (expected_left + expected_right - 1) / 2.0
        grid_y = (expected_top + expected_bottom - 1) / 2.0
        prior_top, prior_left, prior_bottom, prior_right = normalized_boxes[slot_index]
        prior_x = (prior_left + prior_right - 1) / 2.0
        prior_y = (prior_top + prior_bottom - 1) / 2.0

        # At small sizes contours often trace an inner frame, shifting the
        # fitted grid several pixels. Restore the HUD square and regularize
        # each center against the layout prior before sampling the artwork.
        if size < 48 and 0 < bbox[0] and 0 < bbox[1] and bbox[2] < h and bbox[3] < w:
            half = (size - 1) / 2.0
            left = round(((bbox[1] + bbox[3] - 1) / 2.0 + prior_x) / 2.0 - half)
            top = round(((bbox[0] + bbox[2] - 1) / 2.0 + prior_y) / 2.0 - half)
            if 0 < left and 0 < top and left + size < w and top + size < h:
                bbox = (top, left, top + size, left + size)
                grid_x = (grid_x + prior_x) / 2.0
                grid_y = (grid_y + prior_y) / 2.0
                prior_x = (prior_x + left + half) / 2.0
                prior_y = (prior_y + top + half) / 2.0
        slot_crop = img[bbox[0] : bbox[2], bbox[1] : bbox[3]]
        if slot_crop.size:
            slot_edges = cv2.Canny(cv2.cvtColor(slot_crop, cv2.COLOR_BGR2GRAY), 45, 130)
            slot_support = float(np.count_nonzero(slot_edges)) / float(slot_edges.size)
        else:
            slot_support = 0.0
        geometry_quality = (0.80 if source == "detected" else 0.58) * min(
            1.0, 0.5 + slot_support * 8.0
        )
        slots.append(
            BanSlotRegion(
                panel_position=panel.position,
                slot_index=slot_index,
                bbox=bbox,
                source=source,
                geometry_family="panel" if source == "detected" else "grid",
                geometry_quality=geometry_quality,
                slot_support=slot_support,
                clipped=bool(
                    bbox[0] == 0 or bbox[1] == 0 or bbox[2] == h or bbox[3] == w
                ),
                grid_center_x=grid_x,
                grid_center_y=grid_y,
                normalized_center_x=prior_x,
                normalized_center_y=prior_y,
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
