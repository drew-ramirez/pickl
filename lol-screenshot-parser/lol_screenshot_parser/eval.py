import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Iterator, Mapping

COMPACT_EXPECTED_FORMAT = "compact-player-stats-v1"
COMBAT_FIELDS = (
    "kda",
    "largest_killing_spree",
    "largest_multi_kill",
    "crowd_control_score",
    "first_blood",
)
DAMAGE_DEALT_FIELDS = (
    "total_to_champions",
    "physical_to_champions",
    "magic_to_champions",
    "true_to_champions",
    "total_dealt",
    "physical_dealt",
    "magic_dealt",
    "true_dealt",
    "largest_critical_strike",
    "total_damage_to_turrets",
    "total_damage_to_objectives",
)
DAMAGE_TAKEN_FIELDS = (
    "damage_healed",
    "damage_taken",
    "physical_damage_taken",
    "magic_damage_taken",
    "true_damage_taken",
    "self_mitigated_damage",
)
VISION_FIELDS = (
    "vision_score",
    "wards_placed",
    "wards_destroyed",
    "control_wards_purchased",
)
INCOME_FIELDS = (
    "gold_earned",
    "gold_spent",
    "minions_killed",
    "neutral_minions_killed",
    "neutral_minions_killed_in_team_jungle",
    "neutral_minions_killed_in_enemy_jungle",
)
MISC_FIELDS = ("towers_destroyed", "inhibitors_destroyed", "firstblood")


@dataclass(frozen=True)
class JsonDiff:
    path: str
    expected: Any
    actual: Any


@dataclass(frozen=True)
class EvalResult:
    fixture: str
    duration: float
    diffs: list[JsonDiff]
    reviewed_diffs: list[JsonDiff]

    @property
    def passed(self) -> bool:
        return not self.diffs


def _json_diffs(
    expected: Any, actual: Any, path: str = "$", *, strict_extra: bool = True
) -> Iterator[JsonDiff]:
    if type(expected) is not type(actual):
        yield JsonDiff(path, expected, actual)
        return

    if isinstance(expected, dict):
        expected_keys = set(expected)
        actual_keys = set(actual)
        for key in sorted(expected_keys - actual_keys):
            yield JsonDiff(f"{path}.{key}", expected[key], "<missing>")
        if strict_extra:
            for key in sorted(actual_keys - expected_keys):
                yield JsonDiff(f"{path}.{key}", "<missing>", actual[key])
        for key in sorted(expected_keys & actual_keys):
            yield from _json_diffs(
                expected[key], actual[key], f"{path}.{key}", strict_extra=strict_extra
            )
        return

    if isinstance(expected, list):
        if len(expected) != len(actual):
            yield JsonDiff(f"{path}.length", len(expected), len(actual))
        for idx, (exp_item, act_item) in enumerate(zip(expected, actual)):
            yield from _json_diffs(
                exp_item, act_item, f"{path}[{idx}]", strict_extra=strict_extra
            )
        return

    if expected != actual:
        yield JsonDiff(path, expected, actual)


def _zip_fields(fields: Iterable[str], values: list[Any]) -> dict[str, Any]:
    return {field: values[idx] if idx < len(values) else None for idx, field in enumerate(fields)}


def _expand_section(fields: Iterable[str], value: Any) -> dict[str, Any]:
    if isinstance(value, Mapping):
        return dict(value)
    return _zip_fields(fields, list(value))


def _expand_player(player: Mapping[str, Any]) -> dict[str, Any]:
    out = {
        "team": player["team"],
        "summoner": player["summoner"],
        "champion": player["champion"],
    }
    first_blood = False
    if "combat" in player:
        combat = _expand_section(COMBAT_FIELDS, player.get("combat", []))
        first_blood = bool(combat.get("first_blood"))
        combat["first_blood"] = first_blood
        combat["first_blood_kill"] = bool(player.get("first_blood_kill", first_blood))
        out["combat"] = combat
    if "damage_dealt" in player:
        out["damage_dealt"] = _expand_section(DAMAGE_DEALT_FIELDS, player["damage_dealt"])
    if "damage_taken_and_healed" in player:
        out["damage_taken_and_healed"] = _expand_section(
            DAMAGE_TAKEN_FIELDS, player["damage_taken_and_healed"]
        )
    if "vision" in player:
        out["vision"] = _expand_section(VISION_FIELDS, player["vision"])
    if "income_and_minions" in player:
        out["income_and_minions"] = _expand_section(INCOME_FIELDS, player["income_and_minions"])
    if "misc" in player:
        misc = _expand_section(MISC_FIELDS, player.get("misc", []))
        if "firstblood" in misc and misc["firstblood"] is None:
            misc["firstblood"] = first_blood
        out["misc"] = misc
    return out


def _expand_expected(payload: Any) -> Any:
    if not isinstance(payload, dict) or payload.get("format") != COMPACT_EXPECTED_FORMAT:
        return payload

    teams = []
    for team in payload["teams"]:
        teams.append(
            {
                "name": team["name"],
                "kills_deaths_assists": team["kills_deaths_assists"],
                "team_gold_earned_display": team["team_gold_earned_display"],
                "objectives_from_scoreboard_order": team["objectives_from_scoreboard_order"],
                "bans": team["bans"],
                "players": [_expand_player(player) for player in team["players"]],
            }
        )
    return {"meta": payload["meta"], "teams": teams}


def _review_paths(root: Path, fixture: str) -> set[str]:
    path = root / "out" / f"{fixture}.review.json"
    if not path.exists():
        return set()
    with path.open("r", encoding="utf-8") as f:
        payload = json.load(f)
    paths = payload.get("needs_review_paths", [])
    if not isinstance(paths, list):
        return set()
    return {str(p) for p in paths}


def _is_reviewed_path(path: str, review_paths: set[str]) -> bool:
    return any(
        path == review_path
        or path.startswith(f"{review_path}.")
        or path.startswith(f"{review_path}[")
        for review_path in review_paths
    )


def _split_reviewed_diffs(
    diffs: list[JsonDiff], review_paths: set[str]
) -> tuple[list[JsonDiff], list[JsonDiff]]:
    reviewed = [diff for diff in diffs if _is_reviewed_path(diff.path, review_paths)]
    hard = [diff for diff in diffs if diff not in reviewed]
    return hard, reviewed


def discover_fixtures(parser_root: Path | None = None) -> list[str]:
    root = parser_root or Path(__file__).resolve().parents[1]
    return sorted(
        path.stem
        for path in (root / "out").glob("*.json")
        if not path.name.endswith(".review.json")
    )


def eval_fixture(
    fixture: str, parser_root: Path | None = None, *, strict_extra: bool = True
) -> EvalResult:
    try:
        from .parser import timed_parse_images_folder
    except ModuleNotFoundError as exc:
        if exc.name == "cv2":
            raise SystemExit(
                "OpenCV is not installed. Install requirements-dev.txt under Python 3.11 "
                "or run the Docker verification environment."
            ) from exc
        raise

    root = parser_root or Path(__file__).resolve().parents[1]
    fixture_dir = root / "screens" / fixture
    config_path = fixture_dir / "config.json"
    expected_path = root / "out" / f"{fixture}.json"

    if not fixture_dir.exists():
        raise SystemExit(f"Fixture not found: {fixture}")
    if not expected_path.exists():
        raise SystemExit(f"Expected JSON not found: {expected_path.name}")

    parsed, duration = timed_parse_images_folder(
        fixture_dir,
        config_path,
        nameorder=True,
    )
    with expected_path.open("r", encoding="utf-8") as f:
        raw_expected = json.load(f)
        expected = _expand_expected(raw_expected)
    fixture_strict_extra = strict_extra and not (
        isinstance(raw_expected, dict) and raw_expected.get("partial") is True
    )

    hard_diffs, reviewed_diffs = _split_reviewed_diffs(
        list(_json_diffs(expected, parsed, strict_extra=fixture_strict_extra)),
        _review_paths(root, fixture),
    )

    return EvalResult(
        fixture=fixture,
        duration=duration,
        diffs=hard_diffs,
        reviewed_diffs=reviewed_diffs,
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Run parser fixture golden evals.")
    parser.add_argument(
        "--fixture",
        default="tcs-fraudboners-game1",
        help="Fixture name under screens/.",
    )
    parser.add_argument("--all", action="store_true", help="Run every out/*.json fixture.")
    parser.add_argument("--max-diffs", type=int, default=25)
    parser.add_argument(
        "--ignore-extra",
        action="store_true",
        help="Only require expected keys. Missing or changed expected paths still fail.",
    )
    return parser


def main() -> None:
    args = build_parser().parse_args()
    fixtures = discover_fixtures() if args.all else [args.fixture]
    results = [
        eval_fixture(fixture, strict_extra=not args.ignore_extra) for fixture in fixtures
    ]

    print("Fixture | Pages | Critical fields | All fields | Runtime | Notes")
    for result in results:
        status = "PASS" if result.passed else "FAIL"
        note = "golden exact compare"
        if args.ignore_extra:
            note = "golden expected-path compare"
        if result.reviewed_diffs:
            note += f"; {len(result.reviewed_diffs)} reviewed diffs"
        print(
            f"{result.fixture} | {status} | {status} | {status} | "
            f"{result.duration:.2f}s | {note}"
        )

    diffs = [(result.fixture, diff) for result in results for diff in result.diffs]
    if diffs:
        print("\nJSON differences:")
        for fixture, diff in diffs[: args.max_diffs]:
            print(
                f"- {fixture} {diff.path}: expected {diff.expected!r}, actual {diff.actual!r}",
                file=sys.stderr,
            )
        remaining = len(diffs) - args.max_diffs
        if remaining > 0:
            print(f"- ... {remaining} more differences", file=sys.stderr)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
