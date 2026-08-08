from dataclasses import dataclass, field
from typing import Dict, List, Literal, Optional


BBox = tuple[int, int, int, int]


@dataclass
class PlayerMap:
    team: str  # "Blue Side" | "Red Side"
    summoner: str
    champion: str | None = None


@dataclass
class ParseConfig:
    team1_side: str
    # Keep this field order for callers that construct ParseConfig positionally.
    blue_bans: List[str | None] | None = None
    red_bans: List[str | None] | None = None
    roster: List[PlayerMap] = field(default_factory=list)


@dataclass
class PartialState:
    scoreboard: Optional[dict] = None
    stats1: Optional[dict] = None
    stats2: Optional[dict] = None
    stats3: Optional[dict] = None


@dataclass(frozen=True)
class ChampionCandidate:
    champion_id: str
    display_name: str
    variant_id: str
    score: float


@dataclass(frozen=True)
class ChampionMatch:
    champion: str | None
    status: Literal["accepted", "review", "empty"]
    score: float
    margin: float
    second_candidate: str | None
    candidates: tuple[ChampionCandidate, ...]
    bbox: BBox
    source: str = "vision"


@dataclass(frozen=True)
class PlayerPortraitRegion:
    row_index: int
    center_x: float
    center_y: float
    radius: float
    bbox: BBox
    source: Literal["detected", "recovered"] = "detected"


@dataclass(frozen=True)
class BanSlotRegion:
    panel_position: Literal["top", "bottom"]
    slot_index: int
    bbox: BBox
    source: Literal["detected", "recovered"] = "detected"


@dataclass(frozen=True)
class SidePanelLayout:
    position: Literal["top", "bottom"]
    label_bbox: BBox
    content_bbox: BBox
    ban_area_bbox: BBox
    source: Literal["detected", "recovered"] = "detected"


STATS1_LABELS: Dict[str, List[str]] = {
    "kda_str": ["kda"],
    "largest_spree": ["largest killing spree", "largest spree", "killing spree"],
    "largest_multi": ["largest multi kill", "largest multikill", "multi kill"],
    "cc_score": ["crowd control score", "cc score", "crowd control"],
    "first_blood": ["first blood"],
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
    "largest_critical_strike": [
        "largest critical strike",
        "largest crit",
        "largest critical",
    ],
}

STATS2_LABELS: Dict[str, List[str]] = {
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

STATS3_LABELS: Dict[str, List[str]] = {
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
    "inhibitors_destroyed": [
        "inhibitors destroyed",
        "inhibitors",
        "inhibitor destroyed",
        "inhibitors destro",
    ],
}
