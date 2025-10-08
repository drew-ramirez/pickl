###########################################################
# File: champion_template_matching.py
#
# Description:
# Champion template matching tuned for scoreboard portraits.
# Combines Lab chroma, edge magnitude, and ORB descriptor
# similarity inside a circular mask to mitigate team tinting.
###########################################################

import math
import os

import cv2
import numpy as np

###########################################################
# Mask, Radii, and ORB detector (for structural cue)
###########################################################
_TEMPLATE_SIZE = (56, 56)
_OUTER_RADIUS = 24
_INNER_RADIUS = 18

_CENTER_X = 26
_CENTER_Y = 28

_OUTER_MASK = np.zeros(_TEMPLATE_SIZE, dtype=np.uint8)
cv2.circle(_OUTER_MASK, (_CENTER_X, _CENTER_Y), _OUTER_RADIUS, 255, -1)

_INNER_MASK = np.zeros(_TEMPLATE_SIZE, dtype=np.uint8)
cv2.circle(_INNER_MASK, (_CENTER_X, _CENTER_Y), _INNER_RADIUS, 255, -1)

_RING_MASK = cv2.subtract(_OUTER_MASK, _INNER_MASK)

_OUTER_BOOL = _OUTER_MASK.astype(bool)
_INNER_BOOL = _INNER_MASK.astype(bool)
_RING_BOOL = _RING_MASK.astype(bool)

_ORB = cv2.ORB_create(nfeatures=200, scaleFactor=1.1, nlevels=3, edgeThreshold=5)
_BF = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)


###########################################################
# Preprocessing Helpers
###########################################################
def _preprocess_subject(image_bgr):
    """Resize, apply outer mask, and remove the decorative ring."""
    resized = cv2.resize(image_bgr, _TEMPLATE_SIZE, interpolation=cv2.INTER_AREA)
    masked = cv2.bitwise_and(resized, resized, mask=_OUTER_MASK)
    masked[_RING_BOOL] = 0
    return masked


def _standardize_plane(plane):
    plane = plane.astype(np.float32)
    masked_pixels = plane[_OUTER_BOOL]
    mean = masked_pixels.mean()
    std = masked_pixels.std()
    plane = (plane - mean) / (std + 1e-6)
    plane[~_OUTER_BOOL] = 0.0
    return plane


def _compute_lab_stats(preprocessed_bgr):
    lab = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2Lab).astype(np.float32)
    pixels = lab.reshape(-1, 3)[_INNER_BOOL.reshape(-1)]
    mean = pixels.mean(axis=0)
    std = pixels.std(axis=0)
    std = np.maximum(std, 1e-3)
    return mean, std


def _apply_color_transfer(template_bgr, template_mean, template_std, target_mean, target_std):
    lab = cv2.cvtColor(template_bgr, cv2.COLOR_BGR2Lab).astype(np.float32)
    lab_flat = lab.reshape(-1, 3)
    inner_idx = _INNER_BOOL.reshape(-1)
    source_pixels = lab_flat[inner_idx]
    adjusted = ((source_pixels - template_mean) / template_std) * target_std + target_mean
    lab_flat[inner_idx] = adjusted
    lab_adjusted = lab_flat.reshape(lab.shape)
    lab_adjusted = np.clip(lab_adjusted, 0, 255).astype(np.uint8)
    tinted = cv2.cvtColor(lab_adjusted, cv2.COLOR_Lab2BGR)
    tinted[~_OUTER_BOOL] = 0
    return tinted


def _histogram_match_channel(source_channel, target_channel):
    source_values = source_channel[_INNER_BOOL].ravel()
    target_values = target_channel[_INNER_BOOL].ravel()
    if source_values.size == 0 or target_values.size == 0:
        return source_channel

    source_hist, _ = np.histogram(source_values, bins=256, range=(0, 256))
    target_hist, _ = np.histogram(target_values, bins=256, range=(0, 256))

    source_cdf = source_hist.cumsum().astype(np.float32)
    target_cdf = target_hist.cumsum().astype(np.float32)

    if source_cdf[-1] == 0 or target_cdf[-1] == 0:
        return source_channel

    source_cdf /= source_cdf[-1]
    target_cdf /= target_cdf[-1]

    intensity_range = np.arange(256)
    mapping = np.interp(source_cdf, target_cdf, intensity_range)
    mapping = np.clip(mapping, 0, 255).astype(np.float32)

    mapped_channel = mapping[source_channel]
    return mapped_channel.astype(np.uint8)


def _histogram_match_template(template_bgr, target_bgr):
    matched = template_bgr.copy()
    for idx in range(3):
        matched[:, :, idx] = _histogram_match_channel(
            matched[:, :, idx], target_bgr[:, :, idx]
        )
    matched[~_OUTER_BOOL] = 0
    return matched


def _apply_linear_transform(template_bgr, target_bgr):
    source_pixels = template_bgr[_INNER_BOOL].reshape(-1, 3).astype(np.float32)
    target_pixels = target_bgr[_INNER_BOOL].reshape(-1, 3).astype(np.float32)

    if source_pixels.size == 0 or target_pixels.size == 0:
        return template_bgr

    ones = np.ones((source_pixels.shape[0], 1), dtype=np.float32)
    X = np.concatenate([source_pixels, ones], axis=1)
    coeffs, _, _, _ = np.linalg.lstsq(X, target_pixels, rcond=None)

    full_source = template_bgr.reshape(-1, 3).astype(np.float32)
    full_ones = np.ones((full_source.shape[0], 1), dtype=np.float32)
    X_full = np.concatenate([full_source, full_ones], axis=1)
    transformed = X_full @ coeffs
    transformed = transformed.reshape(_TEMPLATE_SIZE[0], _TEMPLATE_SIZE[1], 3)
    transformed = np.clip(transformed, 0, 255).astype(np.uint8)
    transformed[~_OUTER_BOOL] = 0
    return transformed


def _compute_features(preprocessed_bgr):
    lab = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2Lab)
    l_channel, a_channel, b_channel = cv2.split(lab)

    l_equalized = cv2.equalizeHist(l_channel)
    a_blurred = cv2.GaussianBlur(a_channel, (3, 3), 0)
    b_blurred = cv2.GaussianBlur(b_channel, (3, 3), 0)

    l_plane = _standardize_plane(l_equalized)
    a_plane = _standardize_plane(a_blurred)
    b_plane = _standardize_plane(b_blurred)

    grad_x = cv2.Sobel(l_equalized, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(l_equalized, cv2.CV_32F, 0, 1, ksize=3)
    edge_plane = cv2.magnitude(grad_x, grad_y)
    edge_plane = _standardize_plane(edge_plane)

    gray = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2GRAY)
    descriptors = _ORB.detectAndCompute(gray, _OUTER_MASK)[1]

    return {
        "l_plane": l_plane,
        "a_plane": a_plane,
        "b_plane": b_plane,
        "edge_plane": edge_plane,
        "orb_desc": descriptors,
    }


###########################################################
# Template Loading
###########################################################
def load_champion_template_images(champion_asset_directory):
    templates = {}
    for fname in os.listdir(champion_asset_directory):
        if fname.lower().endswith(".png"):
            champ = fname.split("_circle")[0].lower()
            img = cv2.imread(os.path.join(champion_asset_directory, fname))
            if img is not None:
                base = _preprocess_subject(img)
                mean, std = _compute_lab_stats(base)
                templates[champ] = {
                    "base": base,
                    "lab_mean": mean,
                    "lab_std": std,
                }
    return templates


###########################################################
# Similarity Computation
###########################################################
def _plane_similarity(crop_plane, template_plane):
    result = cv2.matchTemplate(crop_plane, template_plane, cv2.TM_CCOEFF_NORMED)
    return float(result[0][0])


def _orb_similarity(crop_desc, template_desc):
    if crop_desc is None or template_desc is None:
        return 0.0
    matches = _BF.match(crop_desc, template_desc)
    if not matches:
        return 0.0
    mean_distance = np.mean([m.distance for m in matches])
    score = 1.0 - (mean_distance / 256.0)
    return max(0.0, min(1.0, float(score)))


def _score_features(crop_features, template_features, crop_color, template_color):
    chroma_score = 0.5 * (
        _plane_similarity(crop_features["a_plane"], template_features["a_plane"])
        + _plane_similarity(crop_features["b_plane"], template_features["b_plane"])
    )
    edge_score = _plane_similarity(
        crop_features["edge_plane"], template_features["edge_plane"]
    )
    light_score = _plane_similarity(
        crop_features["l_plane"], template_features["l_plane"]
    )
    orb_score = _orb_similarity(crop_features["orb_desc"], template_features["orb_desc"])
    inner_crop = crop_color[_INNER_BOOL].astype(np.float32) / 255.0
    inner_template = template_color[_INNER_BOOL].astype(np.float32) / 255.0
    if inner_crop.size and inner_template.size:
        residual = np.mean(np.abs(inner_crop - inner_template))
        color_score = 1.0 - residual
    else:
        color_score = 0.0

    return (
        0.25 * chroma_score
        + 0.25 * edge_score
        + 0.15 * light_score
        + 0.10 * orb_score
        + 0.25 * color_score
    )


###########################################################
# Champion Detection API
###########################################################
def detect_champion_icon(icon_crop, champion_templates, *, min_score=0.30, debug=False):
    crop_preprocessed = _preprocess_subject(icon_crop)
    crop_mean, crop_std = _compute_lab_stats(crop_preprocessed)
    crop_features = _compute_features(crop_preprocessed)

    best_name, best_score = None, -math.inf
    for champ_name, data in champion_templates.items():
        tinted = _apply_color_transfer(
            data["base"],
            data["lab_mean"],
            data["lab_std"],
            crop_mean,
            crop_std,
        )
        tinted = _histogram_match_template(tinted, crop_preprocessed)
        tinted = _apply_linear_transform(tinted, crop_preprocessed)
        template_features = _compute_features(tinted)
        score = _score_features(crop_features, template_features, crop_preprocessed, tinted)
        if score > best_score:
            best_name, best_score = champ_name, score

    if debug:
        print(f"[DEBUG] icon best={best_name} score={best_score:.3f}")
    return best_name if best_score >= min_score else None


###########################################################
# CDN Helper
###########################################################
def generate_champion_cdn_link(champ):
    if not champ:
        return None
    champ = champ.lower().replace(" ", "").replace("'", "")
    return (
        "https://raw.communitydragon.org/latest/game/assets/characters/"
        f"{champ}/hud/{champ}_circle.png"
    )
