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
# Mask, Template Size, and ORB Detector
###########################################################
_TEMPLATE_SIZE = (56, 56)
_CIRCLE_MASK = np.zeros(_TEMPLATE_SIZE, dtype=np.uint8)
cv2.circle(_CIRCLE_MASK, (28, 28), 18, 255, -1)
_CIRCLE_BOOL = _CIRCLE_MASK.astype(bool)

_ORB = cv2.ORB_create(nfeatures=200, scaleFactor=1.1, nlevels=3, edgeThreshold=5)
_BF = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)


###########################################################
# Feature Extraction Helpers
###########################################################
def _resize_and_mask(image_bgr):
    resized = cv2.resize(image_bgr, _TEMPLATE_SIZE, interpolation=cv2.INTER_AREA)
    return cv2.bitwise_and(resized, resized, mask=_CIRCLE_MASK)


def _standardize_plane(plane):
    plane = plane.astype(np.float32)
    masked_pixels = plane[_CIRCLE_BOOL]
    mean = masked_pixels.mean()
    std = masked_pixels.std()
    plane = (plane - mean) / (std + 1e-6)
    plane[~_CIRCLE_BOOL] = 0.0
    return plane


def _orb_descriptors(gray_image):
    keypoints, descriptors = _ORB.detectAndCompute(gray_image, _CIRCLE_MASK)
    return descriptors


def _feature_signature(image_bgr):
    masked = _resize_and_mask(image_bgr)
    lab = cv2.cvtColor(masked, cv2.COLOR_BGR2Lab)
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

    gray_for_orb = cv2.cvtColor(masked, cv2.COLOR_BGR2GRAY)
    orb_desc = _orb_descriptors(gray_for_orb)

    return {
        "l_plane": l_plane,
        "a_plane": a_plane,
        "b_plane": b_plane,
        "edge_plane": edge_plane,
        "orb_desc": orb_desc,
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
                templates[champ] = _feature_signature(img)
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


def _score_signature(crop_sig, template_sig):
    chroma_score = 0.5 * (
        _plane_similarity(crop_sig["a_plane"], template_sig["a_plane"])
        + _plane_similarity(crop_sig["b_plane"], template_sig["b_plane"])
    )
    edge_score = _plane_similarity(crop_sig["edge_plane"], template_sig["edge_plane"])
    light_score = _plane_similarity(crop_sig["l_plane"], template_sig["l_plane"])
    orb_score = _orb_similarity(crop_sig["orb_desc"], template_sig["orb_desc"])

    return 0.35 * chroma_score + 0.25 * edge_score + 0.20 * light_score + 0.20 * orb_score


###########################################################
# Champion Detection API
###########################################################
def detect_champion_icon(icon_crop, champion_templates, *, min_score=0.30, debug=False):
    crop_signature = _feature_signature(icon_crop)
    best_name, best_score = None, -math.inf
    for champ_name, template_signature in champion_templates.items():
        score = _score_signature(crop_signature, template_signature)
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

