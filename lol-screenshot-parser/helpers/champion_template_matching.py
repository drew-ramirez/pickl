###########################################################
# File: champion_template_matching.py
#
# Description:
# Champion template matching tuned for scoreboard portraits.
# Uses dual mask configurations and per-champion weight
# overrides while logging feature contributions for insight.
###########################################################

import math
import os
from dataclasses import dataclass
from typing import Dict, Tuple, List, Optional

import cv2
import numpy as np

_TEMPLATE_SIZE = (56, 56)


@dataclass(frozen=True)
class MaskConfig:
    center_x: int
    center_y: int
    outer_radius: int
    inner_radius: int
    outer_mask: np.ndarray
    inner_mask: np.ndarray
    ring_mask: np.ndarray
    outer_bool: np.ndarray
    inner_bool: np.ndarray
    ring_bool: np.ndarray


def _build_mask_config(center_x: int, center_y: int, outer_radius: int, inner_radius: int) -> MaskConfig:
    outer_mask = np.zeros(_TEMPLATE_SIZE, dtype=np.uint8)
    cv2.circle(outer_mask, (center_x, center_y), outer_radius, 255, -1)

    inner_mask = np.zeros(_TEMPLATE_SIZE, dtype=np.uint8)
    cv2.circle(inner_mask, (center_x, center_y), inner_radius, 255, -1)

    ring_mask = cv2.subtract(outer_mask, inner_mask)

    return MaskConfig(
        center_x=center_x,
        center_y=center_y,
        outer_radius=outer_radius,
        inner_radius=inner_radius,
        outer_mask=outer_mask,
        inner_mask=inner_mask,
        ring_mask=ring_mask,
        outer_bool=outer_mask.astype(bool),
        inner_bool=inner_mask.astype(bool),
        ring_bool=ring_mask.astype(bool),
    )


PRIMARY_MASK_CONFIG = _build_mask_config(center_x=22, center_y=28, outer_radius=24, inner_radius=18)
SECONDARY_MASK_CONFIG = _build_mask_config(center_x=26, center_y=32, outer_radius=24, inner_radius=22)
FALLBACK_MASK_CONFIG = _build_mask_config(center_x=24, center_y=30, outer_radius=22, inner_radius=16)

# Default weights favor the primary mask but allow the secondary to influence results.
PRIMARY_WEIGHT = 0.60
SECONDARY_WEIGHT = 0.40

# (tweak) edge ↑, color ↓, chroma slightly ↓ to reduce color "bending" errors
_FEATURE_WEIGHTS = {
    "chroma": 0.28,
    "edge": 0.32,
    "light": 0.15,
    "orb": 0.10,
    "color": 0.15,
}

_ORB = cv2.ORB_create(nfeatures=200, scaleFactor=1.1, nlevels=3, edgeThreshold=5)
_BF = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)


@dataclass
class TemplateSignature:
    base: np.ndarray
    lab_mean: np.ndarray
    lab_std: np.ndarray


###########################################################
# Preprocessing Helpers
###########################################################

def _preprocess_subject(image_bgr: np.ndarray, mask_config: MaskConfig) -> np.ndarray:
    resized = cv2.resize(image_bgr, _TEMPLATE_SIZE, interpolation=cv2.INTER_AREA)
    masked = cv2.bitwise_and(resized, resized, mask=mask_config.outer_mask)
    masked[mask_config.ring_bool] = 0
    return masked


def _standardize_plane(plane: np.ndarray, mask_config: MaskConfig) -> np.ndarray:
    plane = plane.astype(np.float32)
    masked_pixels = plane[mask_config.outer_bool]
    mean = masked_pixels.mean()
    std = masked_pixels.std()
    plane = (plane - mean) / (std + 1e-6)
    plane[~mask_config.outer_bool] = 0.0
    return plane


def _compute_lab_stats(preprocessed_bgr: np.ndarray, mask_config: MaskConfig) -> Tuple[np.ndarray, np.ndarray]:
    lab = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2Lab).astype(np.float32)
    pixels = lab.reshape(-1, 3)[mask_config.inner_bool.reshape(-1)]
    mean = pixels.mean(axis=0)
    std = pixels.std(axis=0)
    std = np.maximum(std, 1e-3)
    return mean, std


def _apply_color_transfer(template_bgr, template_mean, template_std, target_mean, target_std, mask_config):
    lab = cv2.cvtColor(template_bgr, cv2.COLOR_BGR2Lab).astype(np.float32)
    lab_flat = lab.reshape(-1, 3)
    inner_idx = mask_config.inner_bool.reshape(-1)
    source_pixels = lab_flat[inner_idx]
    adjusted = ((source_pixels - template_mean) / template_std) * target_std + target_mean
    lab_flat[inner_idx] = adjusted
    lab_adjusted = lab_flat.reshape(lab.shape)
    lab_adjusted = np.clip(lab_adjusted, 0, 255).astype(np.uint8)
    tinted = cv2.cvtColor(lab_adjusted, cv2.COLOR_Lab2BGR)
    tinted[~mask_config.outer_bool] = 0
    return tinted


def _histogram_match_channel(source_channel, target_channel, mask_config):
    source_values = source_channel[mask_config.inner_bool].ravel()
    target_values = target_channel[mask_config.inner_bool].ravel()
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


def _histogram_match_template(template_bgr, target_bgr, mask_config):
    matched = template_bgr.copy()
    for idx in range(3):
        matched[:, :, idx] = _histogram_match_channel(
            matched[:, :, idx], target_bgr[:, :, idx], mask_config
        )
    matched[~mask_config.outer_bool] = 0
    return matched


def _apply_linear_transform(template_bgr, target_bgr, mask_config):
    source_pixels = template_bgr[mask_config.inner_bool].reshape(-1, 3).astype(np.float32)
    target_pixels = target_bgr[mask_config.inner_bool].reshape(-1, 3).astype(np.float32)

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
    transformed[~mask_config.outer_bool] = 0
    return transformed


def _compute_features(preprocessed_bgr: np.ndarray, mask_config: MaskConfig) -> Dict[str, np.ndarray]:
    lab = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2Lab)
    l_channel, a_channel, b_channel = cv2.split(lab)

    l_equalized = cv2.equalizeHist(l_channel)
    a_blurred = cv2.GaussianBlur(a_channel, (3, 3), 0)
    b_blurred = cv2.GaussianBlur(b_channel, (3, 3), 0)

    l_plane = _standardize_plane(l_equalized, mask_config)
    a_plane = _standardize_plane(a_blurred, mask_config)
    b_plane = _standardize_plane(b_blurred, mask_config)

    grad_x = cv2.Sobel(l_equalized, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(l_equalized, cv2.CV_32F, 0, 1, ksize=3)
    edge_plane = cv2.magnitude(grad_x, grad_y)
    edge_plane = _standardize_plane(edge_plane, mask_config)

    gray = cv2.cvtColor(preprocessed_bgr, cv2.COLOR_BGR2GRAY)
    descriptors = _ORB.detectAndCompute(gray, mask_config.outer_mask)[1]

    return {
        "l_plane": l_plane,
        "a_plane": a_plane,
        "b_plane": b_plane,
        "edge_plane": edge_plane,
        "orb_desc": descriptors,
    }


def _prepare_template_for_crop(template_entry, crop_mean, crop_std, crop_image, mask_config):
    tinted = _apply_color_transfer(
        template_entry.base,
        template_entry.lab_mean,
        template_entry.lab_std,
        crop_mean,
        crop_std,
        mask_config,
    )
    tinted = _histogram_match_template(tinted, crop_image, mask_config)
    tinted = _apply_linear_transform(tinted, crop_image, mask_config)
    features = _compute_features(tinted, mask_config)
    return tinted, features


###########################################################
# Template Loading
###########################################################

def load_champion_template_images(champion_asset_directory):
    templates = {}
    for fname in os.listdir(champion_asset_directory):
        if fname.lower().endswith(".png"):
            champ = fname.split("_circle")[0].lower()
            img = cv2.imread(os.path.join(champion_asset_directory, fname))
            if img is None:
                continue

            primary_base = _preprocess_subject(img, PRIMARY_MASK_CONFIG)
            primary_mean, primary_std = _compute_lab_stats(primary_base, PRIMARY_MASK_CONFIG)

            secondary_base = _preprocess_subject(img, SECONDARY_MASK_CONFIG)
            secondary_mean, secondary_std = _compute_lab_stats(secondary_base, SECONDARY_MASK_CONFIG)

            templates[champ] = {
                "primary": TemplateSignature(primary_base, primary_mean, primary_std),
                "secondary": TemplateSignature(secondary_base, secondary_mean, secondary_std),
                "raw": img.copy(),
            }
    return templates


###########################################################
# Similarity Computation
###########################################################

def _plane_similarity(crop_plane: np.ndarray, template_plane: np.ndarray) -> float:
    result = cv2.matchTemplate(crop_plane, template_plane, cv2.TM_CCOEFF_NORMED)
    return float(result[0][0])


def _orb_similarity(crop_desc, template_desc) -> float:
    if crop_desc is None or template_desc is None:
        return 0.0
    matches = _BF.match(crop_desc, template_desc)
    if not matches:
        return 0.0
    mean_distance = np.mean([m.distance for m in matches])
    score = 1.0 - (mean_distance / 256.0)
    return max(0.0, min(1.0, float(score)))


def _score_features(crop_features, template_features, crop_color, template_color, mask_config):
    chroma_score = 0.5 * (
        _plane_similarity(crop_features["a_plane"], template_features["a_plane"])
        + _plane_similarity(crop_features["b_plane"], template_features["b_plane"])
    )
    edge_score = _plane_similarity(crop_features["edge_plane"], template_features["edge_plane"])
    light_score = _plane_similarity(crop_features["l_plane"], template_features["l_plane"])
    orb_score = (
        _orb_similarity(crop_features["orb_desc"], template_features["orb_desc"])
        if _FEATURE_WEIGHTS["orb"] > 0
        else 0.0
    )

    inner_crop = crop_color[mask_config.inner_bool].astype(np.float32) / 255.0
    inner_template = template_color[mask_config.inner_bool].astype(np.float32) / 255.0
    if inner_crop.size and inner_template.size:
        residual = np.mean(np.abs(inner_crop - inner_template))
        color_score = 1.0 - residual
    else:
        color_score = 0.0

    contributions = {
        "chroma": chroma_score,
        "edge": edge_score,
        "light": light_score,
        "orb": orb_score,
        "color": color_score,
    }

    def _normalize(value: float) -> float:
        return max(1e-6, min(1.0, (value + 1.0) / 2.0))

    weighted_log_sum = 0.0
    weight_sum = 0.0
    normalized_map = {}

    for key, weight in _FEATURE_WEIGHTS.items():
        if weight <= 0:
            normalized_map[key] = 0.0
            continue
        normalized_value = _normalize(contributions[key])
        normalized_map[key] = normalized_value
        weighted_log_sum += weight * math.log(normalized_value)
        weight_sum += weight

    total = math.exp(weighted_log_sum / weight_sum) if weight_sum > 0 else 0.0
    contributions["normalized"] = normalized_map
    contributions["total"] = total
    return total, contributions


###########################################################
# Champion Detection API
###########################################################

# aliases so internal ids never leak
_ALIASES = {
    "monkeyking": "wukong",
    "armordillo": "rammus",
    "jester": "shaco",
    "cardmaster": "twistedfate",
    "steamgolem": "blitzcrank",
}

def _canonicalize(name: str) -> str:
    n = name.lower().replace(" ", "").replace("'", "")
    return _ALIASES.get(n, n)

# near-tie breaker: prefer support pool when hinted
_SUPPORT_POOL = {
    # first iteration
    "leona","nautilus","braum","rakan","thresh","yuumi","lulu","nami","morgana","sona","taric","alistar","blitzcrank","galio",
    # additions from u.gg
    "amumu","elise","nidalee","velkoz","milio","fiddlesticks","janna","soraka","maokai","seraphine",
    "renata","renataglasc","bard","karma","poppy","teemo","brand","leblanc","senna","pyke","rell","zilean","zyra",
    "tahmkench","pantheon","hwei","neeko","sylas","swain","lux","xerath","shaco","zoe","shen","ashe"
}

# (add) micro-alignment offsets (cheap ±1px search to absorb tiny geometry drift)
_OFFSETS: List[Tuple[int,int]] = [(0,0),(1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)]

def detect_champion_icon(icon_crop, champion_templates, *, min_score=0.30, debug=False, role_hint: Optional[str]=None):
    # aggregate best score per champion across small alignment offsets
    per_champ_best: Dict[str, Tuple[float, Tuple[float, float], Dict[str, float], Dict[str, float]]] = {}

    for dx, dy in _OFFSETS:
        if dx or dy:
            M = np.float32([[1, 0, dx], [0, 1, dy]])
            shifted = cv2.warpAffine(icon_crop, M, (icon_crop.shape[1], icon_crop.shape[0]),
                                     flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT101)
        else:
            shifted = icon_crop

        crop_primary = _preprocess_subject(shifted, PRIMARY_MASK_CONFIG)
        primary_mean, primary_std = _compute_lab_stats(crop_primary, PRIMARY_MASK_CONFIG)
        primary_features = _compute_features(crop_primary, PRIMARY_MASK_CONFIG)

        crop_secondary = _preprocess_subject(shifted, SECONDARY_MASK_CONFIG)
        secondary_mean, secondary_std = _compute_lab_stats(crop_secondary, SECONDARY_MASK_CONFIG)
        secondary_features = _compute_features(crop_secondary, SECONDARY_MASK_CONFIG)

        for champ_name, signatures in champion_templates.items():
            templ_primary = signatures["primary"]
            tinted_primary, template_primary_features = _prepare_template_for_crop(
                templ_primary,
                primary_mean,
                primary_std,
                crop_primary,
                PRIMARY_MASK_CONFIG,
            )
            primary_score, primary_detail = _score_features(
                primary_features,
                template_primary_features,
                crop_primary,
                tinted_primary,
                PRIMARY_MASK_CONFIG,
            )

            templ_secondary = signatures["secondary"]
            tinted_secondary, template_secondary_features = _prepare_template_for_crop(
                templ_secondary,
                secondary_mean,
                secondary_std,
                crop_secondary,
                SECONDARY_MASK_CONFIG,
            )
            secondary_score, secondary_detail = _score_features(
                secondary_features,
                template_secondary_features,
                crop_secondary,
                tinted_secondary,
                SECONDARY_MASK_CONFIG,
            )

            primary_weight = PRIMARY_WEIGHT
            secondary_weight = SECONDARY_WEIGHT

            delta_chroma = secondary_detail["chroma"] - primary_detail["chroma"]

            if delta_chroma > 0.05:
                adjustment = min(0.15, delta_chroma * 0.30)
                primary_weight = max(0.25, primary_weight - adjustment)
            elif delta_chroma < -0.05:
                adjustment = min(0.15, (-delta_chroma) * 0.30)
                primary_weight = min(0.75, primary_weight + adjustment)

            edge_delta = secondary_detail["edge"] - primary_detail["edge"]
            if abs(delta_chroma) <= 0.03:
                if edge_delta > 0.05:
                    primary_weight = max(0.25, primary_weight - 0.10)
                elif edge_delta < -0.05:
                    primary_weight = min(0.75, primary_weight + 0.10)

            secondary_weight = 1.0 - primary_weight

            combined_score = primary_weight * primary_score + secondary_weight * secondary_score

            if (
                primary_detail["chroma"] < 0.45
                and secondary_detail["chroma"] < 0.45
            ):
                combined_score *= 0.90

            prev = per_champ_best.get(champ_name)
            if (prev is None) or (combined_score > prev[0]):
                per_champ_best[champ_name] = (
                    combined_score,
                    (primary_weight, secondary_weight),
                    primary_detail,
                    secondary_detail,
                )

    results: List[Tuple[str, float, Tuple[float, float], Dict[str, float], Dict[str, float]]] = [
        (name, score, weights, pdet, sdet)
        for name, (score, weights, pdet, sdet) in per_champ_best.items()
    ]
    results.sort(key=lambda item: item[1], reverse=True)

    best_name, best_score, _, _, _ = results[0]
    original_top_score = best_score

    # fallback path unchanged, but runs on the post-alignment winners
    if best_score < min_score and len(results) > 1:
        fallback_crop = _preprocess_subject(icon_crop, FALLBACK_MASK_CONFIG)
        fallback_mean, fallback_std = _compute_lab_stats(fallback_crop, FALLBACK_MASK_CONFIG)
        fallback_features = _compute_features(fallback_crop, FALLBACK_MASK_CONFIG)
        refined_candidates = []
        for champ_name, combined_score, weights, primary_detail, secondary_detail in results[:3]:
            raw_template = champion_templates[champ_name]["raw"]
            fallback_base = _preprocess_subject(raw_template, FALLBACK_MASK_CONFIG)
            fallback_mean_t, fallback_std_t = _compute_lab_stats(fallback_base, FALLBACK_MASK_CONFIG)
            fallback_sig = TemplateSignature(fallback_base, fallback_mean_t, fallback_std_t)
            tinted_fallback, fallback_template_features = _prepare_template_for_crop(
                fallback_sig,
                fallback_mean,
                fallback_std,
                fallback_crop,
                FALLBACK_MASK_CONFIG,
            )
            fallback_score, _ = _score_features(
                fallback_features,
                fallback_template_features,
                fallback_crop,
                tinted_fallback,
                FALLBACK_MASK_CONFIG,
            )
            refined_candidates.append(
                (
                    champ_name,
                    max(combined_score, fallback_score),
                    weights,
                    primary_detail,
                    secondary_detail,
                )
            )
        refined_candidates.sort(key=lambda item: item[1], reverse=True)
        champ_name, best_score, weights, primary_detail, secondary_detail = refined_candidates[0]
        best_name = champ_name
        results = refined_candidates + results[3:]  
        results.sort(key=lambda item: item[1], reverse=True)
        if debug and best_score > original_top_score:
            print(f"[CHECK HERE] Fallback mask boosted {champ_name} to {best_score:.3f}")

    # (add) near-tie breaker with optional role hint (e.g., "support")
    if len(results) >= 2:
        margin = results[0][1] - results[1][1]
        if margin < 0.012 and role_hint == "support":
            # walk top-5 to prefer a support-shaped champ when extremely close
            for cand_name, cand_score, *_ in results[:5]:
                if _canonicalize(cand_name) in _SUPPORT_POOL:
                    best_name, best_score = cand_name, cand_score
                    break

    if debug:
        print("[CHECK HERE] Champion score breakdown top 5:")
        for champ_name, combined_score, weights, primary_detail, secondary_detail in results[:5]:
            print(f"    {champ_name:<15} combined={combined_score:.3f} "
                  f"(wP={weights[0]:.2f}, wS={weights[1]:.2f})")
            print(f"        primary: total={primary_detail['total']:.3f} "
                  f"chroma={primary_detail['chroma']:.3f} "
                  f"edge={primary_detail['edge']:.3f} "
                  f"light={primary_detail['light']:.3f} "
                  f"orb={primary_detail['orb']:.3f} "
                  f"color={primary_detail['color']:.3f}")
            print(f"        secondary: total={secondary_detail['total']:.3f} "
                  f"chroma={secondary_detail['chroma']:.3f} "
                  f"edge={secondary_detail['edge']:.3f} "
                  f"light={secondary_detail['light']:.3f} "
                  f"orb={secondary_detail['orb']:.3f} "
                  f"color={secondary_detail['color']:.3f}")

    # canonicalize so internal ids (e.g., monkeyking) never leak
    best_name = _canonicalize(best_name)
    return best_name if best_score >= min_score else None


###########################################################
# CDN Helper
###########################################################

def generate_champion_cdn_link(champ):
    if not champ:
        return None
    champ = _canonicalize(champ)
    return (
        "https://raw.communitydragon.org/latest/game/assets/characters/"
        f"{champ}/hud/{champ}_circle.png"
    )
