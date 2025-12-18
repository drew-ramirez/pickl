import json
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional


@dataclass
class PlayerMap:
    team: str  # "Blue Side" | "Red Side"
    summoner: str
    champion: str


@dataclass
class ParseConfig:
    team1_side: str
    blue_bans: List[str]
    red_bans: List[str]
    roster: List[PlayerMap]


@dataclass
class PartialState:
    scoreboard: Optional[dict] = None
    stats1: Optional[dict] = None
    stats2: Optional[dict] = None
    stats3: Optional[dict] = None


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
        red_bans = cfg.get("red_bans", [])
        roster = [PlayerMap(**p) for p in cfg.get("roster", [])]

    if args.blue_bans:
        blue_bans = [b.strip() for b in args.blue_bans.split(",") if b.strip()]
    if args.red_bans:
        red_bans = [b.strip() for b in args.red_bans.split(",") if b.strip()]

    if args.roster_file:
        with open(args.roster_file, "r", encoding="utf-8") as f:
            js = json.load(f)
        roster = [PlayerMap(**p) for p in js]

    if not roster:
        raise SystemExit(
            "Roster missing. Provide --config with 'roster' or --roster-file."
        )

    return ParseConfig(
        team1_side=team1_side, blue_bans=blue_bans, red_bans=red_bans, roster=roster
    )
