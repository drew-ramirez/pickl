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
            "Config roster entries must include team and summoner."
        ) from exc

    if not roster:
        raise ConfigError("Roster missing. Provide config with a non-empty roster.")

    blue_bans = payload.get("blue_bans")
    red_bans = payload.get("red_bans")
    if blue_bans is not None and not isinstance(blue_bans, list):
        raise ConfigError("Config bans must be lists.")
    if red_bans is not None and not isinstance(red_bans, list):
        raise ConfigError("Config bans must be lists.")

    def optional_bans(value: Any) -> List[str | None] | None:
        if not value:
            return None
        return [str(item).strip() if item is not None else None for item in value]

    return ParseConfig(
        team1_side=payload.get("team1_side", "Blue Side"),
        blue_bans=optional_bans(blue_bans),
        red_bans=optional_bans(red_bans),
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


def load_config(path: Optional[str], args) -> Optional[ParseConfig]:
    roster: List[PlayerMap] = []
    blue_bans: List[str | None] | None = None
    red_bans: List[str | None] | None = None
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

    has_cli_config = bool(
        path or args.roster_file or args.blue_bans or args.red_bans or team1_side
    )
    if not roster and not has_cli_config:
        return None
    if not roster:
        raise ConfigError(
            "Roster missing. Provide --config with 'roster' or --roster-file."
        )

    return ParseConfig(team1_side, blue_bans, red_bans, roster)


def config_from_payload(
    config: ParseConfig | Dict[str, Any] | str | Path | None,
) -> Optional[ParseConfig]:
    if config is None:
        return None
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
