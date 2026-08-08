"""Versioned deterministic descriptor/profile identities.

Only one profile is production-selected at a time.  Experimental descriptors
can be evaluated against the same physical-row observations without silently
changing the runtime catalog or its calibration.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass


@dataclass(frozen=True)
class DescriptorProfile:
    profile_id: str
    feature_order: tuple[str, ...]
    weights: tuple[float, ...]
    shrink_interpolation: str
    enlarge_interpolation: str
    view_policy: str

    @property
    def identity_hash(self) -> str:
        payload = json.dumps(
            {
                "profile_id": self.profile_id,
                "feature_order": self.feature_order,
                "weights": self.weights,
                "shrink_interpolation": self.shrink_interpolation,
                "enlarge_interpolation": self.enlarge_interpolation,
                "view_policy": self.view_policy,
            },
            sort_keys=True,
        ).encode("utf-8")
        return hashlib.sha256(payload).hexdigest()


PRODUCTION_PROFILE = DescriptorProfile(
    profile_id="lab-gradient-chroma-v1",
    feature_order=("lab_l", "gradient", "lab_a", "lab_b"),
    weights=(0.55, 0.30, 0.075, 0.075),
    shrink_interpolation="INTER_AREA",
    enlarge_interpolation="INTER_CUBIC",
    view_policy="local-shared-fallback-consensus-v1",
)

EXPERIMENTAL_PROFILES = (
    PRODUCTION_PROFILE,
    DescriptorProfile(
        profile_id="masked-phog-v1",
        feature_order=("lab_l", "phog", "lab_a", "lab_b"),
        weights=(0.45, 0.40, 0.075, 0.075),
        shrink_interpolation="INTER_AREA",
        enlarge_interpolation="INTER_CUBIC",
        view_policy="local-shared-fallback-consensus-v1",
    ),
    DescriptorProfile(
        profile_id="dct-lbp-ablation-v1",
        feature_order=("lab_l", "dct", "lbp", "lab_a"),
        weights=(0.50, 0.25, 0.15, 0.10),
        shrink_interpolation="INTER_AREA",
        enlarge_interpolation="INTER_CUBIC",
        view_policy="local-shared-fallback-consensus-v1",
    ),
)


def get_profile(profile_id: str) -> DescriptorProfile:
    for profile in EXPERIMENTAL_PROFILES:
        if profile.profile_id == profile_id:
            return profile
    raise KeyError(f"Unknown champion descriptor profile: {profile_id}")
