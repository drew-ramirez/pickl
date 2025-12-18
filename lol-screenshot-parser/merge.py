import difflib
import itertools
import re
from typing import Any, Dict, List, Optional, Tuple

from layout import norm_text
from models import ParseConfig, PartialState, PlayerMap


def levenshtein(a: Optional[str], b: Optional[str]) -> int:
    if a == b:
        return 0
    if a is None or b is None:
        return 9_999
    a, b = a.strip(), b.strip()
    da, db = len(a), len(b)
    dp = [[0] * (db + 1) for _ in range(da + 1)]
    for i in range(da + 1):
        dp[i][0] = i
    for j in range(db + 1):
        dp[0][j] = j
    for i in range(1, da + 1):
        ai = a[i - 1]
        for j in range(1, db + 1):
            cost = 0 if ai == b[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    return dp[da][db]


def parse_kills(kda: Optional[str]) -> Optional[int]:
    if not kda:
        return None
    m = re.match(r"(\d+)\s*/\s*(\d+)\s*/\s*(\d+)", kda)
    return int(m.group(1)) if m else None


def build_sb_kda_targets(
    scoreboard: Dict[str, Any], cfg: ParseConfig
) -> Dict[str, List[Optional[str]]]:
    """Return per-team list (length 5) of scoreboard KDAs aligned to roster order."""
    rows = scoreboard.get("rows", [])
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    def find_row_kda_for_name(team: str, summ: str) -> Optional[str]:
        for r in rows:
            if r.get("team") == team and r.get("name"):
                if (
                    difflib.SequenceMatcher(
                        None, norm_text(r["name"]), norm_text(summ)
                    ).ratio()
                    >= 0.70
                ):
                    return r.get("kda")
        return None

    blue_targets = [find_row_kda_for_name("Blue Side", p.summoner) for p in blue_roster]
    red_targets = [find_row_kda_for_name("Red Side", p.summoner) for p in red_roster]
    return {"Blue Side": blue_targets, "Red Side": red_targets}


def assignment_cost(
    targets: List[Optional[str]], cols_kda: List[Optional[str]]
) -> Tuple[int, Tuple[int, ...]]:
    """Brute-force 5! to find min Levenshtein total cost; returns (cost, perm)."""
    costs = [[levenshtein(targets[i], cols_kda[j]) for j in range(5)] for i in range(5)]
    best_perm = None
    best_cost = 1_000_000
    for perm in itertools.permutations(range(5)):
        c = sum(costs[i][perm[i]] for i in range(5))
        if c < best_cost:
            best_cost = c
            best_perm = perm
    return best_cost, best_perm


from typing import Callable


def choose_hypothesis(
    state: PartialState,
    cfg: ParseConfig,
    debug_hook: Optional[Callable[[Dict[str, Any]], None]] = None,
) -> Dict[str, Any]:
    """
    Try both hypotheses:
      H1: left=Red, right=Blue
      H2: left=Blue, right=Red
    For each, per-team assignment vs scoreboard KDAs.
    Score by (total_cost, kill_mismatch) and pick best.
    """
    assert state.stats1 is not None and state.scoreboard is not None

    stats_kda = state.stats1.get("kda_str_str", [None] * 10)
    targets = build_sb_kda_targets(state.scoreboard, cfg)

    # Scoreboard team kills from anchored totals (pref) or header tuples
    blue_team_kills = state.scoreboard.get("blue_totals", {}).get(
        "kda", (None, None, None)
    )[0]
    red_team_kills = state.scoreboard.get("red_totals", {}).get(
        "kda", (None, None, None)
    )[0]
    if blue_team_kills is None or red_team_kills is None:
        t1 = state.scoreboard.get("team1_kda", (None, None, None))
        t2 = state.scoreboard.get("team2_kda", (None, None, None))
        if cfg.team1_side == "Blue Side":
            blue_team_kills = blue_team_kills or t1[0]
            red_team_kills = red_team_kills or t2[0]
        else:
            blue_team_kills = blue_team_kills or t2[0]
            red_team_kills = red_team_kills or t1[0]

    hypotheses = [
        {"left": "Red Side", "right": "Blue Side"},
        {"left": "Blue Side", "right": "Red Side"},
    ]
    results = []

    for hyp in hypotheses:
        cols_for_team = {
            hyp["left"]: list(range(0, 5)),
            hyp["right"]: list(range(5, 10)),
        }
        team_cols_kda = {
            team: [stats_kda[c] for c in cols] for team, cols in cols_for_team.items()
        }

        red_cost, red_perm = assignment_cost(
            targets["Red Side"], team_cols_kda["Red Side"]
        )
        blue_cost, blue_perm = assignment_cost(
            targets["Blue Side"], team_cols_kda["Blue Side"]
        )
        total_cost = (red_cost if red_perm else 1_000_000) + (
            blue_cost if blue_perm else 1_000_000
        )

        mapped_cols_red = (
            [cols_for_team["Red Side"][red_perm[i]] for i in range(5)]
            if red_perm
            else list(range(5, 10))
        )
        mapped_cols_blue = (
            [cols_for_team["Blue Side"][blue_perm[i]] for i in range(5)]
            if blue_perm
            else list(range(0, 5))
        )

        def sum_kills(mapped_cols: List[int]) -> Optional[int]:
            ks = [parse_kills(stats_kda[c]) for c in mapped_cols]
            return None if any(k is None for k in ks) else sum(ks)

        red_stats_kills = sum_kills(mapped_cols_red)
        blue_stats_kills = sum_kills(mapped_cols_blue)

        kill_mismatch = 0
        if red_team_kills is not None and red_stats_kills is not None:
            kill_mismatch += abs(red_stats_kills - red_team_kills)
        if blue_team_kills is not None and blue_stats_kills is not None:
            kill_mismatch += abs(blue_stats_kills - blue_team_kills)

        results.append(
            {
                "hyp": hyp,
                "total_cost": total_cost,
                "kill_mismatch": kill_mismatch,
                "mapped_cols": {
                    "Red Side": mapped_cols_red,
                    "Blue Side": mapped_cols_blue,
                },
            }
        )

    results.sort(key=lambda r: (r["total_cost"], r["kill_mismatch"]))
    if debug_hook:
        debug_hook({"candidates": results})
    best = results[0]
    if len(results) > 1 and results[0]["total_cost"] == results[1]["total_cost"]:
        if results[1]["kill_mismatch"] < results[0]["kill_mismatch"]:
            best = results[1]
    if debug_hook:
        debug_hook({"chosen": best})
    return best


def to_schema(
    state: PartialState,
    cfg: ParseConfig,
    assignment_debug: Optional[Callable[[Dict[str, Any]], None]] = None,
) -> Dict[str, Any]:
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")

    meta = state.scoreboard["meta"]

    # Raw column buckets (0..9 left toright)
    col_buckets: List[Dict[str, Any]] = [
        {
            "combat": {
                "kda": None,
                "largest_killing_spree": None,
                "largest_multi_kill": None,
                "crowd_control_score": None,
            },
            "damage_dealt": {
                "total_to_champions": None,
                "physical_to_champions": None,
                "magic_to_champions": None,
                "true_to_champions": None,
                "total_dealt": None,
                "physical_dealt": None,
                "magic_dealt": None,
                "true_dealt": None,
                "largest_critical_strike": None,
                "total_damage_to_turrets": None,
                "total_damage_to_objectives": None,
            },
            "damage_taken_and_healed": {
                "damage_healed": None,
                "damage_taken": None,
                "physical_damage_taken": None,
                "magic_damage_taken": None,
                "true_damage_taken": None,
                "self_mitigated_damage": None,
            },
            "vision": {
                "vision_score": None,
                "wards_placed": None,
                "wards_destroyed": None,
                "control_wards_purchased": None,
            },
            "income_and_minions": {
                "gold_earned": None,
                "gold_spent": None,
                "minions_killed": None,
                "neutral_minions_killed": None,
                "neutral_minions_killed_in_team_jungle": None,
                "neutral_minions_killed_in_enemy_jungle": None,
            },
            "misc": {"towers_destroyed": None, "inhibitors_destroyed": None},
        }
        for _ in range(10)
    ]

    # Fill from stats pages
    if state.stats1:
        s1 = state.stats1
        for i, k in enumerate(s1.get("kda_str_str", [None] * 10)):
            col_buckets[i]["combat"]["kda"] = k
        maps1 = {
            "largest_spree": ("combat", "largest_killing_spree"),
            "largest_multi": ("combat", "largest_multi_kill"),
            "cc_score": ("combat", "crowd_control_score"),
            "tdtc": ("damage_dealt", "total_to_champions"),
            "phys_to_champ": ("damage_dealt", "physical_to_champions"),
            "magic_to_champ": ("damage_dealt", "magic_to_champions"),
            "true_to_champ": ("damage_dealt", "true_to_champions"),
            "total_dealt": ("damage_dealt", "total_dealt"),
            "phys_dealt": ("damage_dealt", "physical_dealt"),
            "magic_dealt": ("damage_dealt", "magic_dealt"),
            "true_dealt": ("damage_dealt", "true_dealt"),
            "largest_critical_strike": ("damage_dealt", "largest_critical_strike"),
        }
        for key, (sect, field) in maps1.items():
            if key in s1:
                vec = s1.get(key, [None] * 10)
                for i, val in enumerate(vec):
                    col_buckets[i][sect][field] = val

    if state.stats2:
        s2 = state.stats2
        if "total_damage_to_turrets" in s2:
            for i, val in enumerate(s2.get("total_damage_to_turrets", [None] * 10)):
                col_buckets[i]["damage_dealt"]["total_damage_to_turrets"] = val
        if "total_damage_to_objectives" in s2:
            for i, val in enumerate(s2.get("total_damage_to_objectives", [None] * 10)):
                col_buckets[i]["damage_dealt"]["total_damage_to_objectives"] = val
        for key in [
            "largest_critical_strike",
            "damage_healed",
            "damage_taken",
            "physical_damage_taken",
            "magic_damage_taken",
            "true_damage_taken",
            "self_mitigated_damage",
        ]:
            if key in s2:
                vec = s2.get(key, [None] * 10)
                for i, val in enumerate(vec):
                    if key == "largest_critical_strike":
                        col_buckets[i]["damage_dealt"][key] = val
                    else:
                        col_buckets[i]["damage_taken_and_healed"][key] = val

    if state.stats3:
        s3 = state.stats3
        for key in [
            "vision_score",
            "wards_placed",
            "wards_destroyed",
            "control_wards_purchased",
        ]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["vision"][key] = val
        for key in [
            "gold_earned",
            "gold_spent",
            "minions_killed",
            "neutral_minions_killed",
            "neutral_minions_killed_in_team_jungle",
            "neutral_minions_killed_in_enemy_jungle",
        ]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["income_and_minions"][key] = val
        for key in ["towers_destroyed", "inhibitors_destroyed"]:
            vec = s3.get(key, [None] * 10)
            for i, val in enumerate(vec):
                col_buckets[i]["misc"][key] = val

    # Compute best side and per-team column mapping
    if not state.stats1:
        mapped_cols = {"Red Side": list(range(0, 5)), "Blue Side": list(range(5, 10))}
    else:
        best = choose_hypothesis(state, cfg, debug_hook=assignment_debug)
        mapped_cols = best["mapped_cols"]

    # Build teams using roster order + mapped columns
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    # Totals already anchored in parse_scoreboard()
    blue_tot = state.scoreboard.get("blue_totals", {})
    red_tot = state.scoreboard.get("red_totals", {})

    def roster_targets_from_scoreboard(team: str) -> List[Optional[str]]:
        return build_sb_kda_targets(state.scoreboard, cfg)[team]

    def bake_team(
        name: str,
        roster5: List[PlayerMap],
        mapped_cols_for_team: List[int],
        totals,
        bans,
    ):
        out_players = []
        # For KDA backfill
        targets = roster_targets_from_scoreboard(name)
        for i, p in enumerate(roster5):
            col_idx = mapped_cols_for_team[i]
            base = col_buckets[col_idx]
            # Backfill KDA if null/invalid with scoreboard per-player KDA (targets[i])
            kda_val = base["combat"]["kda"]
            valid_stats = bool(kda_val and re.match(r"^\d+/\d+/\d+$", kda_val))
            target = targets[i] if targets and i < len(targets) else None
            valid_target = bool(target and re.match(r"^\d+/\d+/\d+$", target.replace(" ", "")))
            if not valid_stats and valid_target:
                base["combat"]["kda"] = target.replace(" ", "")
            out_players.append(
                {
                    "team": name,
                    "summoner": p.summoner,
                    "champion": p.champion,
                    "combat": base["combat"],
                    "damage_dealt": base["damage_dealt"],
                    "damage_taken_and_healed": base["damage_taken_and_healed"],
                    "vision": base["vision"],
                    "income_and_minions": base["income_and_minions"],
                    "misc": base["misc"],
                }
            )
        kda = list(totals.get("kda", (None, None, None)))
        gold = totals.get("gold")
        objs = totals.get("objs", [None] * 6)
        return {
            "name": name,
            "kills_deaths_assists": kda,
            "team_gold_earned_display": gold,
            "objectives_from_scoreboard_order": objs,
            "bans": bans,
            "players": out_players,
        }

    blue_team = bake_team(
        "Blue Side", blue_roster, mapped_cols["Blue Side"], blue_tot, cfg.blue_bans
    )
    red_team = bake_team(
        "Red Side", red_roster, mapped_cols["Red Side"], red_tot, cfg.red_bans
    )

    return {"meta": meta, "teams": [blue_team, red_team]}
