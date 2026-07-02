import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Dict, List, Optional

from .exceptions import ConfigError
from .models import ParseConfig, PlayerMap


def load_config_from_dict(payload: Dict[str, Any]) -> ParseConfig:
    if not isinstance(payload, dict):
        raise ConfigError("Config must be a JSON object.")

    roster_payload = payload.get("roster", [])
    if not isinstance(roster_payload, list):
        raise ConfigError("Config roster must be a list.")

    try:
        roster = [PlayerMap(**p) for p in roster_payload]
    except TypeError as exc:
        raise ConfigError(
            "Config roster entries must include team, summoner, and champion."
        ) from exc

    if not roster:
        raise ConfigError("Roster missing. Provide config with a non-empty roster.")

    blue_bans = payload.get("blue_bans", [])
    red_bans = payload.get("red_bans", [])
    if not isinstance(blue_bans, list) or not isinstance(red_bans, list):
        raise ConfigError("Config bans must be lists.")

    return ParseConfig(
        team1_side=payload.get("team1_side", "Blue Side"),
        blue_bans=[str(b) for b in blue_bans],
        red_bans=[str(b) for b in red_bans],
        roster=roster,
    )


def load_config_file(path: str | Path) -> ParseConfig:
    cfg_path = Path(path)
    if not cfg_path.exists():
        raise ConfigError(f"Config file not found: {cfg_path.name}")
    try:
        with cfg_path.open("r", encoding="utf-8") as f:
            return load_config_from_dict(json.load(f))
    except json.JSONDecodeError as exc:
        raise ConfigError("Config file must contain valid JSON.") from exc


def load_config(path: Optional[str], args) -> ParseConfig:
    roster: List[PlayerMap] = []
    blue_bans: List[str] = []
    red_bans: List[str] = []
    team1_side = args.team1_side

    if path:
        cfg = load_config_file(path)
        team1_side = cfg.team1_side
        blue_bans = cfg.blue_bans
        red_bans = cfg.red_bans
        roster = cfg.roster

    if args.blue_bans:
        blue_bans = [b.strip() for b in args.blue_bans.split(",") if b.strip()]
    if args.red_bans:
        red_bans = [b.strip() for b in args.red_bans.split(",") if b.strip()]

    if args.roster_file:
        with open(args.roster_file, "r", encoding="utf-8") as f:
            js = json.load(f)
        roster = [PlayerMap(**p) for p in js]

    if not roster:
        raise ConfigError(
            "Roster missing. Provide --config with 'roster' or --roster-file."
        )

    return ParseConfig(
        team1_side=team1_side, blue_bans=blue_bans, red_bans=red_bans, roster=roster
    )


def config_from_payload(config: ParseConfig | Dict[str, Any] | str | Path) -> ParseConfig:
    if isinstance(config, ParseConfig):
        return config
    if isinstance(config, (str, Path)):
        return load_config_file(config)
    return load_config_from_dict(config)


def args_for_config(
    team1_side: str = "Blue Side",
    blue_bans: Optional[str] = None,
    red_bans: Optional[str] = None,
    roster_file: Optional[str] = None,
) -> SimpleNamespace:
    return SimpleNamespace(
        team1_side=team1_side,
        blue_bans=blue_bans,
        red_bans=red_bans,
        roster_file=roster_file,
    )
