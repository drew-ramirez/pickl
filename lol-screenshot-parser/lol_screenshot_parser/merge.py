import difflib
import itertools
import re
from typing import Any, Callable, Dict, List, Optional, Tuple

from .exceptions import ParserError
from .champion_assets import normalize_champion_key
from .layout import norm_text
from .models import ParseConfig, PartialState, PlayerMap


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


def build_sb_row_targets(
    scoreboard: Dict[str, Any], cfg: ParseConfig
) -> Dict[str, List[Optional[int]]]:
    """Return local scoreboard row index for each roster slot when name OCR is usable."""
    rows = scoreboard.get("rows", [])
    out: Dict[str, List[Optional[int]]] = {"Blue Side": [], "Red Side": []}
    for team in ("Blue Side", "Red Side"):
        team_rows = [row for row in rows if row.get("team") == team][:5]
        used: set[int] = set()
        roster = [p for p in cfg.roster if p.team == team][:5]
        for player in roster:
            best_idx: Optional[int] = None
            best_score = 0.0
            target_name = norm_text(player.summoner)
            for idx, row in enumerate(team_rows):
                if idx in used or not row.get("name"):
                    continue
                row_name = norm_text(str(row["name"]))
                score = difflib.SequenceMatcher(None, row_name, target_name).ratio()
                if target_name in row_name or row_name in target_name:
                    score = max(score, 0.92)
                if score > best_score:
                    best_idx, best_score = idx, score
            if best_idx is not None and best_score >= 0.62:
                used.add(best_idx)
                out[team].append(best_idx)
            else:
                out[team].append(None)
    return out


def build_scoreboard_stat_targets(
    scoreboard: Dict[str, Any], cfg: ParseConfig
) -> Dict[str, List[Dict[str, Optional[int]]]]:
    rows = scoreboard.get("rows", [])
    row_targets = build_sb_row_targets(scoreboard, cfg)
    out: Dict[str, List[Dict[str, Optional[int]]]] = {"Blue Side": [], "Red Side": []}
    for team in ("Blue Side", "Red Side"):
        team_rows = [row for row in rows if row.get("team") == team][:5]
        for row_idx in row_targets.get(team, []):
            if row_idx is not None and row_idx < len(team_rows):
                row = team_rows[row_idx]
                out[team].append({"cs": row.get("cs"), "gold": row.get("gold")})
            else:
                out[team].append({"cs": None, "gold": None})
    return out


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


def disambiguate_duplicate_kda(
    roster_indices: List[int],
    candidate_cols: List[int],
    stat_targets: List[Dict[str, Optional[int]]],
    col_buckets: List[Dict[str, Any]],
) -> Dict[int, int]:
    if len(roster_indices) != len(candidate_cols) or len(roster_indices) <= 1:
        return {}
    best_mapping: Dict[int, int] = {}
    best_cost = float("inf")
    for perm in itertools.permutations(candidate_cols):
        cost = 0
        for roster_idx, col_idx in zip(roster_indices, perm):
            target = stat_targets[roster_idx] if roster_idx < len(stat_targets) else {}
            bucket = col_buckets[col_idx]
            target_cs = target.get("cs")
            target_gold = target.get("gold")
            parsed_cs = bucket["income_and_minions"].get("minions_killed")
            parsed_gold = bucket["income_and_minions"].get("gold_earned")
            if target_cs is not None and parsed_cs is not None:
                cost += abs(int(target_cs) - int(parsed_cs)) * 8
            if target_gold is not None and parsed_gold is not None:
                cost += abs(int(target_gold) - int(parsed_gold))
        if cost < best_cost:
            best_cost = cost
            best_mapping = {
                roster_idx: col_idx for roster_idx, col_idx in zip(roster_indices, perm)
            }
    return best_mapping


def assignment_cost_with_scoreboard_stats(
    team: str,
    cols: List[int],
    stats_kda: List[Optional[str]],
    kda_targets: Dict[str, List[Optional[str]]],
    stat_targets: Dict[str, List[Dict[str, Optional[int]]]],
    col_buckets: List[Dict[str, Any]],
) -> Tuple[int, Tuple[int, ...]]:
    costs: List[List[int]] = []
    for roster_idx in range(5):
        row_costs: List[int] = []
        target_kda = kda_targets.get(team, [None] * 5)[roster_idx]
        target_stats = stat_targets.get(team, [{} for _ in range(5)])[roster_idx]
        for col in cols:
            cost = 0
            col_kda = stats_kda[col] if col < len(stats_kda) else None
            if target_kda and col_kda:
                cost += levenshtein(target_kda.replace(" ", ""), col_kda) * 500
            elif target_kda or col_kda:
                cost += 250

            bucket = col_buckets[col]
            parsed_gold = bucket["income_and_minions"].get("gold_earned")
            parsed_cs = bucket["income_and_minions"].get("minions_killed")
            parsed_neutral = bucket["income_and_minions"].get("neutral_minions_killed")
            target_gold = target_stats.get("gold")
            target_cs = target_stats.get("cs")
            if target_gold is not None and parsed_gold is not None:
                cost += min(1000, abs(int(target_gold) - int(parsed_gold)) // 25)
            if target_cs is not None and parsed_cs is not None:
                total_cs = int(parsed_cs) + int(parsed_neutral or 0)
                cost += min(1000, abs(int(target_cs) - total_cs) * 8)
            row_costs.append(cost)
        costs.append(row_costs)

    best_perm: Tuple[int, ...] = tuple(range(5))
    best_cost = 1_000_000
    for perm in itertools.permutations(range(5)):
        cost = sum(costs[i][perm[i]] for i in range(5))
        if cost < best_cost:
            best_cost = cost
            best_perm = perm
    return best_cost, best_perm


def choose_hypothesis(
    state: PartialState,
    cfg: ParseConfig,
    debug_hook: Optional[Callable[[Dict[str, Any]], None]] = None,
    col_buckets: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Try both hypotheses:
      H1: left=Red, right=Blue
      H2: left=Blue, right=Red
    For each, per-team assignment vs scoreboard KDAs.
    Score by (total_cost, kill_mismatch) and pick best.
    """
    if state.stats1 is None or state.scoreboard is None:
        raise ParserError("Stats1 and scoreboard pages are required for assignment.")

    stats_kda = state.stats1.get("kda_str_str", [None] * 10)
    targets = build_sb_kda_targets(state.scoreboard, cfg)
    row_targets = build_sb_row_targets(state.scoreboard, cfg)
    stat_targets = build_scoreboard_stat_targets(state.scoreboard, cfg)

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

        def mapped_from_signals(team: str, perm: Tuple[int, ...]) -> List[int]:
            cols = cols_for_team[team]
            mapped: List[Optional[int]] = [None] * 5
            used_cols: set[int] = set()
            valid_kda_targets = sum(
                1
                for target in targets.get(team, [])
                if target and re.match(r"^\d+\s*/\s*\d+\s*/\s*\d+$", target)
            )

            if col_buckets is not None:
                _, stat_perm = assignment_cost_with_scoreboard_stats(
                    team, cols, stats_kda, targets, stat_targets, col_buckets
                )
                for i in range(5):
                    col = cols[stat_perm[i]]
                    if mapped[i] is None and col not in used_cols:
                        mapped[i] = col
                        used_cols.add(col)

            if perm and valid_kda_targets >= 3:
                kda_groups: Dict[Optional[str], List[int]] = {}
                for i, target in enumerate(targets.get(team, [])):
                    normalized = target.replace(" ", "") if target else None
                    kda_groups.setdefault(normalized, []).append(i)

                for group in kda_groups.values():
                    if len(group) <= 1:
                        continue
                    available_cols = [cols[perm[i]] for i in group]
                    if col_buckets is not None:
                        best_order = disambiguate_duplicate_kda(
                            group, available_cols, stat_targets.get(team, []), col_buckets
                        )
                        for roster_idx, col in best_order.items():
                            if mapped[roster_idx] is None and col not in used_cols:
                                mapped[roster_idx] = col
                                used_cols.add(col)

                for i in range(5):
                    col = cols[perm[i]]
                    if mapped[i] is None and col not in used_cols:
                        mapped[i] = col
                        used_cols.add(col)
            for i, row_idx in enumerate(row_targets.get(team, [])):
                if row_idx is None or row_idx >= len(cols):
                    continue
                col = cols[row_idx]
                if mapped[i] is None and col not in used_cols:
                    mapped[i] = col
                    used_cols.add(col)
            if perm:
                for i in range(5):
                    col = cols[perm[i]]
                    if mapped[i] is None and col not in used_cols:
                        mapped[i] = col
                        used_cols.add(col)
            remaining = [col for col in cols if col not in used_cols]
            for i in range(5):
                if mapped[i] is None:
                    mapped[i] = remaining.pop(0) if remaining else cols[i]
            return [int(col) for col in mapped]

        mapped_cols_red = mapped_from_signals("Red Side", red_perm)
        mapped_cols_blue = mapped_from_signals("Blue Side", blue_perm)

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
                "name_matches": sum(
                    1
                    for team in ("Red Side", "Blue Side")
                    for row_idx in row_targets.get(team, [])
                    if row_idx is not None
                ),
                "mapped_cols": {
                    "Red Side": mapped_cols_red,
                    "Blue Side": mapped_cols_blue,
                },
            }
        )

    results.sort(key=lambda r: (r["kill_mismatch"], r["total_cost"], -r["name_matches"]))
    if debug_hook:
        debug_hook({"candidates": results})
    best = results[0]
    if len(results) > 1 and results[0]["total_cost"] == results[1]["total_cost"]:
        if results[1]["kill_mismatch"] < results[0]["kill_mismatch"]:
            best = results[1]
    if debug_hook:
        debug_hook({"chosen": best})
    return best


def _build_column_buckets(state: PartialState) -> List[Dict[str, Any]]:
    """Build the ten stats-page column observations without assigning identity."""
    buckets: List[Dict[str, Any]] = [
        {
            "combat": {
                "kda": None,
                "largest_killing_spree": None,
                "largest_multi_kill": None,
                "crowd_control_score": None,
                "first_blood": False,
                "first_blood_kill": False,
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
            "misc": {
                "towers_destroyed": None,
                "inhibitors_destroyed": None,
                "firstblood": False,
            },
        }
        for _ in range(10)
    ]

    if state.stats1:
        page = state.stats1
        for index, value in enumerate(page.get("kda_str_str", [None] * 10)):
            buckets[index]["combat"]["kda"] = value
        fields = {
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
        for key, (section, field) in fields.items():
            for index, value in enumerate(page.get(key, [None] * 10)):
                buckets[index][section][field] = value
        for index, value in enumerate(page.get("first_blood", [False] * 10)):
            first_blood = bool(value)
            buckets[index]["combat"]["first_blood"] = first_blood
            buckets[index]["combat"]["first_blood_kill"] = first_blood
            buckets[index]["misc"]["firstblood"] = first_blood

    if state.stats2:
        page = state.stats2
        for key in ("total_damage_to_turrets", "total_damage_to_objectives"):
            for index, value in enumerate(page.get(key, [None] * 10)):
                buckets[index]["damage_dealt"][key] = value
        for key in (
            "largest_critical_strike",
            "damage_healed",
            "damage_taken",
            "physical_damage_taken",
            "magic_damage_taken",
            "true_damage_taken",
            "self_mitigated_damage",
        ):
            for index, value in enumerate(page.get(key, [None] * 10)):
                if key == "largest_critical_strike":
                    if buckets[index]["damage_dealt"][key] is None and value is not None:
                        buckets[index]["damage_dealt"][key] = value
                else:
                    buckets[index]["damage_taken_and_healed"][key] = value

    if state.stats3:
        page = state.stats3
        for key in (
            "vision_score",
            "wards_placed",
            "wards_destroyed",
            "control_wards_purchased",
        ):
            for index, value in enumerate(page.get(key, [None] * 10)):
                buckets[index]["vision"][key] = value
        for key in (
            "gold_earned",
            "gold_spent",
            "minions_killed",
            "neutral_minions_killed",
            "neutral_minions_killed_in_team_jungle",
            "neutral_minions_killed_in_enemy_jungle",
        ):
            for index, value in enumerate(page.get(key, [None] * 10)):
                buckets[index]["income_and_minions"][key] = value
        for key in ("towers_destroyed", "inhibitors_destroyed"):
            for index, value in enumerate(page.get(key, [None] * 10)):
                buckets[index]["misc"][key] = value
    return buckets


def _physical_rows(scoreboard: Dict[str, Any], physical_team: str) -> List[Dict[str, Any]]:
    rows = scoreboard.get("rows", [])
    selected = [
        row
        for index, row in enumerate(rows)
        if isinstance(row, dict)
        and row.get("physical_team", "team1" if index < 5 else "team2")
        == physical_team
    ]
    return selected[:5]


def _assign_physical_columns(
    rows: List[Dict[str, Any]],
    columns: List[int],
    stats_kda: List[Optional[str]],
    buckets: List[Dict[str, Any]],
) -> Dict[str, Any]:
    ranked: List[Tuple[int, Tuple[int, ...]]] = []
    for permutation in itertools.permutations(columns):
        total = 0
        for slot, column in enumerate(permutation):
            row = rows[slot] if slot < len(rows) else {}
            target_kda = row.get("kda")
            column_kda = stats_kda[column] if column < len(stats_kda) else None
            if target_kda and column_kda:
                total += levenshtein(
                    str(target_kda).replace(" ", ""),
                    str(column_kda).replace(" ", ""),
                ) * 500
            elif target_kda or column_kda:
                total += 250
            target_gold = row.get("gold")
            target_cs = row.get("cs")
            income = buckets[column]["income_and_minions"]
            column_gold = income.get("gold_earned")
            column_cs = income.get("minions_killed")
            column_neutral = income.get("neutral_minions_killed")
            if target_gold is not None and column_gold is not None:
                total += min(1000, abs(int(target_gold) - int(column_gold)) // 25)
            if target_cs is not None and column_cs is not None:
                total += min(
                    1000,
                    abs(int(target_cs) - int(column_cs) - int(column_neutral or 0)) * 8,
                )
        ranked.append((total, permutation))
    ranked.sort(key=lambda item: (item[0], item[1]))
    best_cost, best_permutation = ranked[0]
    tied = len(ranked) > 1 and ranked[1][0] == best_cost
    return {
        "cost": best_cost,
        "columns": list(best_permutation),
        "tied": tied,
        "runner_up_cost": ranked[1][0] if len(ranked) > 1 else None,
    }


def _choose_physical_layout(
    state: PartialState, buckets: List[Dict[str, Any]]
) -> Dict[str, Any]:
    scoreboard = state.scoreboard or {}
    stats_kda = (state.stats1 or {}).get("kda_str_str", [None] * 10)
    candidates: List[Dict[str, Any]] = []
    for layout_name, team1_columns, team2_columns in (
        ("left=team1/right=team2", list(range(5)), list(range(5, 10))),
        ("left=team2/right=team1", list(range(5, 10)), list(range(5))),
    ):
        assignments = {
            "team1": _assign_physical_columns(
                _physical_rows(scoreboard, "team1"), team1_columns, stats_kda, buckets
            ),
            "team2": _assign_physical_columns(
                _physical_rows(scoreboard, "team2"), team2_columns, stats_kda, buckets
            ),
        }
        kill_mismatch = 0
        for physical_team in ("team1", "team2"):
            expected = scoreboard.get(f"{physical_team}_kda", (None, None, None))
            expected_kills = expected[0] if isinstance(expected, (list, tuple)) and expected else None
            parsed_kills = [
                parse_kills(stats_kda[column] if column < len(stats_kda) else None)
                for column in assignments[physical_team]["columns"]
            ]
            if expected_kills is not None and all(value is not None for value in parsed_kills):
                kill_mismatch += abs(int(expected_kills) - sum(int(value) for value in parsed_kills))
        candidates.append(
            {
                "layout": layout_name,
                "total_cost": sum(value["cost"] for value in assignments.values()),
                "kill_mismatch": kill_mismatch,
                "assignments": assignments,
            }
        )
    candidates.sort(
        key=lambda candidate: (
            candidate["kill_mismatch"],
            candidate["total_cost"],
            candidate["layout"],
        )
    )
    chosen = candidates[0]
    layout_tie = len(candidates) > 1 and (
        candidates[0]["kill_mismatch"], candidates[0]["total_cost"]
    ) == (candidates[1]["kill_mismatch"], candidates[1]["total_cost"])
    review_reasons = []
    if state.stats1 is None:
        review_reasons.append("stats_kda_missing")
    if layout_tie:
        review_reasons.append("layout_tie")
    if any(value["tied"] for value in chosen["assignments"].values()):
        review_reasons.append("row_assignment_tie")
    if chosen["kill_mismatch"]:
        review_reasons.append("team_kill_mismatch")
    return {
        "status": "review" if review_reasons else "accepted",
        "chosen": chosen,
        "candidates": candidates,
        "review_reasons": review_reasons,
    }


def _compact_champion_match(value: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(value, dict):
        return None
    keys = (
        "champion",
        "status",
        "score",
        "margin",
        "second_candidate",
        "candidates",
        "bbox",
        "source",
        "consensus_support",
        "geometry_quality",
        "profile_id",
        "profile_hash",
        "catalog_id",
        "review_reason",
    )
    return {key: value.get(key) for key in keys if key in value}


def to_draft_schema(
    state: PartialState,
    optional_config: Optional[ParseConfig] = None,
) -> Dict[str, Any]:
    """Project raw page observations into the versioned physical-row draft."""
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")
    scoreboard = state.scoreboard
    rows = scoreboard.get("rows", [])
    if len(rows) != 10:
        raise ParserError("A screenshot draft requires exactly ten physical rows.")

    buckets = _build_column_buckets(state)
    layout = _choose_physical_layout(state, buckets)
    chosen = layout["chosen"]
    mapped_columns = {
        team: chosen["assignments"][team]["columns"] for team in ("team1", "team2")
    }
    draft_rows: List[Dict[str, Any]] = []
    for index, row in enumerate(rows):
        physical_team = row.get("physical_team", "team1" if index < 5 else "team2")
        slot = int(row.get("physical_slot", index % 5))
        row_id = f"{physical_team}:{slot}"
        column = mapped_columns[physical_team][slot]
        observed_name = row.get("name_observation")
        if not isinstance(observed_name, dict):
            value = row.get("name")
            observed_name = {
                "raw": value or "",
                "value": value,
                "normalized": norm_text(str(value)) if value else "",
                "confidence": None,
                "status": "review" if value else "empty",
                "bbox": None,
            }
        draft_rows.append(
            {
                "row_id": row_id,
                "slot": slot,
                "physical_team": physical_team,
                "observed_name": observed_name,
                "champion_match": _compact_champion_match(row.get("champion_match")),
                "scoreboard": {
                    "kda": row.get("kda"),
                    "cs": row.get("cs"),
                    "gold": row.get("gold"),
                },
                "stats_column": column,
                "stats_assignment": {
                    "status": layout["status"],
                    "cost": chosen["assignments"][physical_team]["cost"],
                    "tied": chosen["assignments"][physical_team]["tied"],
                    "review_reasons": layout["review_reasons"],
                },
                "stats": buckets[column],
            }
        )

    visual = scoreboard.get("visual_recognition", {})
    meta = scoreboard.get("meta", {})
    result_word = scoreboard.get("result_word", meta.get("result_word"))
    winner_physical_team = scoreboard.get("winner_physical_team")
    if winner_physical_team not in ("team1", "team2"):
        winner_physical_team = (
            "team1" if result_word == "Victory" else "team2"
            if result_word == "Defeat"
            else None
        )
    orientation_side = (
        optional_config.team1_side
        if optional_config and optional_config.team1_side in ("Blue Side", "Red Side")
        else None
    )
    return {
        "schema_version": 1,
        "result_kind": "screenshot_draft",
        "meta": {
            "map": meta.get("map", "Summoner's Rift"),
            "queue": meta.get("queue", "Custom"),
            "game_time": meta.get("game_time"),
            "date": meta.get("date"),
            "game_id": meta.get("game_id"),
            "result_word": result_word,
            "winner_physical_team": winner_physical_team,
        },
        "orientation": {
            "team1_side": orientation_side,
            "status": "resolved" if orientation_side else "unresolved",
            "source": "config" if orientation_side else None,
        },
        "physical_teams": {
            "team1": {
                "totals": {
                    "kda": list(scoreboard.get("team1_kda", (None, None, None))),
                    "gold": scoreboard.get("team1_gold"),
                },
                "objectives_from_scoreboard_order": scoreboard.get(
                    "team1_objectives", scoreboard.get("team1_objs", [None] * 6)
                ),
                "bans": [
                    _compact_champion_match(match)
                    for match in visual.get("top_bans", [])
                    if isinstance(match, dict)
                ],
            },
            "team2": {
                "totals": {
                    "kda": list(scoreboard.get("team2_kda", (None, None, None))),
                    "gold": scoreboard.get("team2_gold"),
                },
                "objectives_from_scoreboard_order": scoreboard.get(
                    "team2_objectives", scoreboard.get("team2_objs", [None] * 6)
                ),
                "bans": [
                    _compact_champion_match(match)
                    for match in visual.get("bottom_bans", [])
                    if isinstance(match, dict)
                ],
            },
        },
        "rows": draft_rows,
        "stats_assignment": {
            "status": layout["status"],
            "chosen_layout": chosen,
            "candidates": layout["candidates"],
            "review_reasons": layout["review_reasons"],
        },
    }


def to_schema(
    state: PartialState,
    cfg: ParseConfig,
    assignment_debug: Optional[Callable[[Dict[str, Any]], None]] = None,
) -> Dict[str, Any]:
    if not state.scoreboard:
        raise RuntimeError("Scoreboard page missing; cannot merge.")

    meta = {
        key: value
        for key, value in state.scoreboard["meta"].items()
        if key != "result_word"
    }

    # Raw column buckets (0..9 left toright)
    col_buckets: List[Dict[str, Any]] = [
        {
            "combat": {
                "kda": None,
                "largest_killing_spree": None,
                "largest_multi_kill": None,
                "crowd_control_score": None,
                "first_blood": False,
                "first_blood_kill": False,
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
            "misc": {
                "towers_destroyed": None,
                "inhibitors_destroyed": None,
                "firstblood": False,
            },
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
        for i, val in enumerate(s1.get("first_blood", [False] * 10)):
            is_first_blood = bool(val)
            col_buckets[i]["combat"]["first_blood"] = is_first_blood
            col_buckets[i]["combat"]["first_blood_kill"] = is_first_blood
            col_buckets[i]["misc"]["firstblood"] = is_first_blood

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
                        if col_buckets[i]["damage_dealt"][key] is None and val is not None:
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
        best = choose_hypothesis(
            state, cfg, debug_hook=assignment_debug, col_buckets=col_buckets
        )
        mapped_cols = best["mapped_cols"]

    # Build teams using roster order + mapped columns
    blue_roster = [p for p in cfg.roster if p.team == "Blue Side"][:5]
    red_roster = [p for p in cfg.roster if p.team == "Red Side"][:5]

    visual = state.scoreboard.get("visual_recognition", {})
    scoreboard_rows = state.scoreboard.get("rows", [])
    row_targets_by_team = build_sb_row_targets(state.scoreboard, cfg)

    def visual_match_for_player(team: str, roster_index: int) -> Optional[Dict[str, Any]]:
        team_rows = [row for row in scoreboard_rows if row.get("team") == team][:5]
        targets = row_targets_by_team.get(team, [])
        if roster_index >= len(targets):
            return None
        row_index = targets[roster_index]
        if row_index is None or row_index >= len(team_rows):
            return None
        match = team_rows[row_index].get("champion_match")
        return match if isinstance(match, dict) else None

    top_ban_matches = visual.get("top_bans", [])
    bottom_ban_matches = visual.get("bottom_bans", [])
    top_ban_matches = top_ban_matches if isinstance(top_ban_matches, list) else []
    bottom_ban_matches = bottom_ban_matches if isinstance(bottom_ban_matches, list) else []
    if cfg.team1_side == "Blue Side":
        blue_ban_matches, red_ban_matches = top_ban_matches, bottom_ban_matches
    else:
        blue_ban_matches, red_ban_matches = bottom_ban_matches, top_ban_matches
    blue_bans = _resolved_bans(cfg.blue_bans, blue_ban_matches, state.scoreboard)
    red_bans = _resolved_bans(cfg.red_bans, red_ban_matches, state.scoreboard)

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
            base = normalize_player_bucket(col_buckets[col_idx])
            # Backfill KDA if null/invalid with scoreboard per-player KDA (targets[i])
            kda_val = base["combat"]["kda"]
            valid_stats = bool(kda_val and re.match(r"^\d+/\d+/\d+$", kda_val))
            target = targets[i] if targets and i < len(targets) else None
            valid_target = bool(target and re.match(r"^\d+/\d+/\d+$", target.replace(" ", "")))
            if not valid_stats and valid_target:
                base["combat"]["kda"] = target.replace(" ", "")
            champion = resolve_visual_champion(
                p.champion,
                visual_match_for_player(name, i),
                state.scoreboard,
            )
            out_players.append(
                {
                    "team": name,
                    "summoner": p.summoner,
                    "champion": champion,
                    "combat": base["combat"],
                    "damage_dealt": base["damage_dealt"],
                    "damage_taken_and_healed": base["damage_taken_and_healed"],
                    "vision": base["vision"],
                    "income_and_minions": base["income_and_minions"],
                    "misc": base["misc"],
                }
            )
        kda = sum_player_kdas(out_players) or list(totals.get("kda", (None, None, None)))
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
        "Blue Side", blue_roster, mapped_cols["Blue Side"], blue_tot, blue_bans
    )
    red_team = bake_team(
        "Red Side", red_roster, mapped_cols["Red Side"], red_tot, red_bans
    )

    return {"meta": meta, "teams": [blue_team, red_team]}


def sum_player_kdas(players: List[Dict[str, Any]]) -> Optional[List[int]]:
    totals = [0, 0, 0]
    for player in players:
        kda = player.get("combat", {}).get("kda")
        if not isinstance(kda, str):
            return None
        match = re.match(r"^(\d+)/(\d+)/(\d+)$", kda)
        if not match:
            return None
        for idx, value in enumerate(match.groups()):
            totals[idx] += int(value)
    return totals


def normalize_player_bucket(bucket: Dict[str, Any]) -> Dict[str, Any]:
    """Copy one parsed player bucket and default missing numeric stat cells to zero."""
    out: Dict[str, Any] = {}
    for section, values in bucket.items():
        if not isinstance(values, dict):
            out[section] = values
            continue
        out[section] = {}
        for field, value in values.items():
            if field == "kda":
                out[section][field] = value
            elif isinstance(value, bool):
                out[section][field] = value
            elif value is None:
                out[section][field] = 0
            else:
                out[section][field] = value
    return out


def _non_empty_override(value: Optional[str]) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _canonical_override(value: str, scoreboard: Optional[dict] = None) -> str:
    """Preserve display names while accepting stable internal aliases."""
    visual = (scoreboard or {}).get("visual_recognition", {})
    catalog_names = visual.get("catalog_display_names", [])
    normalized = normalize_champion_key(value)
    for name in catalog_names:
        if normalize_champion_key(str(name)) == normalized:
            return str(name)
    return value.strip()


def resolve_visual_champion(
    human_override: Optional[str], match: Optional[Dict[str, Any]], scoreboard: Optional[dict] = None
) -> Optional[str]:
    """Apply explicit override > accepted vision > unresolved/review precedence."""
    if _non_empty_override(human_override):
        return _canonical_override(str(human_override), scoreboard)
    if isinstance(match, dict) and match.get("status") == "accepted":
        champion = match.get("champion")
        return champion if isinstance(champion, str) and champion.strip() else None
    return None


def _resolved_bans(
    override: Optional[List[str | None]],
    visual_matches: List[Dict[str, Any]],
    scoreboard: dict,
) -> List[Optional[str]]:
    if not visual_matches and not override:
        return []
    values: List[Optional[str]] = []
    for index in range(5):
        explicit = override[index] if override and index < len(override) else None
        match = visual_matches[index] if index < len(visual_matches) else None
        values.append(resolve_visual_champion(explicit, match, scoreboard))
    return values
