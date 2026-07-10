import { numericFromString } from './domain';
import { isJsonObject } from './types';
import type {
  JsonObject,
  JsonValue,
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from './types';
import type {
  ObjectiveKind,
  PlayerLine,
  PlayerStats,
  Side,
  TeamSummary,
} from '$lib/types/matches';

export type EditablePlayer = PlayerLine & { id: string; slot: number };

export const STAT_FIELD_MAP: Record<string, string> = {
  'combat.kda': 'combat.kda',
  'combat.largestKillingSpree': 'combat.largest_killing_spree',
  'combat.largestMultiKill': 'combat.largest_multi_kill',
  'combat.crowdControlScore': 'combat.crowd_control_score',
  'combat.firstblood': 'combat.first_blood',
  'damageDealt.totalToChampions': 'damage_dealt.total_to_champions',
  'damageDealt.physicalToChampions': 'damage_dealt.physical_to_champions',
  'damageDealt.magicToChampions': 'damage_dealt.magic_to_champions',
  'damageDealt.trueToChampions': 'damage_dealt.true_to_champions',
  'damageDealt.totalDealt': 'damage_dealt.total_dealt',
  'damageDealt.physicalDealt': 'damage_dealt.physical_dealt',
  'damageDealt.magicDealt': 'damage_dealt.magic_dealt',
  'damageDealt.trueDealt': 'damage_dealt.true_dealt',
  'damageDealt.largestCriticalStrike': 'damage_dealt.largest_critical_strike',
  'damageDealt.totalDamageToTurrets': 'damage_dealt.total_damage_to_turrets',
  'damageDealt.totalDamageToObjectives':
    'damage_dealt.total_damage_to_objectives',
  'damageTakenAndHealed.damageTaken': 'damage_taken_and_healed.damage_taken',
  'damageTakenAndHealed.physicalDamageTaken':
    'damage_taken_and_healed.physical_damage_taken',
  'damageTakenAndHealed.magicDamageTaken':
    'damage_taken_and_healed.magic_damage_taken',
  'damageTakenAndHealed.trueDamageTaken':
    'damage_taken_and_healed.true_damage_taken',
  'damageTakenAndHealed.selfMitigatedDamage':
    'damage_taken_and_healed.self_mitigated_damage',
  'damageTakenAndHealed.damageHealed': 'damage_taken_and_healed.damage_healed',
  'vision.visionScore': 'vision.vision_score',
  'vision.wardsPlaced': 'vision.wards_placed',
  'vision.wardsDestroyed': 'vision.wards_destroyed',
  'vision.controlWardsPurchased': 'vision.control_wards_purchased',
  'incomeAndMinions.goldEarned': 'income_and_minions.gold_earned',
  'incomeAndMinions.goldSpent': 'income_and_minions.gold_spent',
  'incomeAndMinions.minionsKilled': 'income_and_minions.minions_killed',
  'incomeAndMinions.neutralMinionsKilled':
    'income_and_minions.neutral_minions_killed',
  'incomeAndMinions.neutralMinionsKilledInTeamJungle':
    'income_and_minions.neutral_minions_killed_in_team_jungle',
  'incomeAndMinions.neutralMinionsKilledInEnemyJungle':
    'income_and_minions.neutral_minions_killed_in_enemy_jungle',
  'misc.towersDestroyed': 'misc.towers_destroyed',
  'misc.inhibitorsDestroyed': 'misc.inhibitors_destroyed',
};

export const NUMERIC_FIELDS = new Set<string>(
  Object.keys(STAT_FIELD_MAP).filter(
    (field) => field !== 'combat.kda' && field !== 'combat.firstblood',
  ),
);
export const BOOLEAN_FIELDS = new Set<string>(['combat.firstblood']);

export const MATCH_OBJECTIVE_KEYS: ObjectiveKind[] = [
  'towers',
  'inhibitors',
  'barons',
  'dragons',
  'heralds',
  'grubs',
];

const toSideLabel = (side: TeamSide): Side =>
  side === 'blue' ? 'Blue Side' : 'Red Side';

const parseKda = (
  value: string | null | undefined,
): [number, number, number] => {
  if (!value) return [0, 0, 0];
  const parts = value.split('/').map((p) => numericFromString(p, 0) ?? 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
};

const emptyStats = (): PlayerStats => ({
  combat: {
    kda: '',
    largestKillingSpree: 0,
    largestMultiKill: 0,
    crowdControlScore: 0,
    firstblood: false,
  },
  damageDealt: {
    totalToChampions: 0,
    physicalToChampions: 0,
    magicToChampions: 0,
    trueToChampions: 0,
    totalDealt: 0,
    physicalDealt: 0,
    magicDealt: 0,
    trueDealt: 0,
    largestCriticalStrike: 0,
    totalDamageToTurrets: 0,
    totalDamageToObjectives: 0,
  },
  damageTakenAndHealed: {
    damageHealed: 0,
    damageTaken: 0,
    physicalDamageTaken: 0,
    magicDamageTaken: 0,
    trueDamageTaken: 0,
    selfMitigatedDamage: 0,
  },
  vision: {
    visionScore: 0,
    wardsPlaced: 0,
    wardsDestroyed: 0,
    controlWardsPurchased: 0,
  },
  incomeAndMinions: {
    goldEarned: 0,
    goldSpent: 0,
    minionsKilled: 0,
    neutralMinionsKilled: 0,
    neutralMinionsKilledInTeamJungle: 0,
    neutralMinionsKilledInEnemyJungle: 0,
  },
  misc: {
    towersDestroyed: 0,
    inhibitorsDestroyed: 0,
  },
});

export function buildEditablePlayers(params: {
  players: PlayerRow[];
  playerStatAssignments: Record<string, JsonObject>;
  firstBloodId: string | null;
}): EditablePlayer[] {
  const { players, playerStatAssignments, firstBloodId } = params;

  return players.map((row) => {
    const summonerKey =
      typeof row.summoner === 'string' && row.summoner.trim().length
        ? row.summoner.trim().toLowerCase()
        : null;
    const assigned =
      playerStatAssignments[row.id] ??
      (summonerKey ? playerStatAssignments[summonerKey] : undefined) ??
      (row.summoner ? playerStatAssignments[row.summoner] : undefined) ??
      {};
    const combat = isJsonObject(assigned.combat) ? assigned.combat : {};
    const damage = isJsonObject(assigned.damage_dealt)
      ? assigned.damage_dealt
      : {};
    const taken = isJsonObject(assigned.damage_taken_and_healed)
      ? assigned.damage_taken_and_healed
      : {};
    const vision = isJsonObject(assigned.vision) ? assigned.vision : {};
    const income = isJsonObject(assigned.income_and_minions)
      ? assigned.income_and_minions
      : {};
    const misc = isJsonObject(assigned.misc) ? assigned.misc : {};
    const numericInput = (value: JsonValue | undefined) =>
      typeof value === 'string' || typeof value === 'number'
        ? value
        : undefined;

    const kdaString =
      typeof combat.kda === 'string' && combat.kda.trim().length
        ? combat.kda
        : (row.kda ?? '');
    const [k, d, a] = parseKda(kdaString);
    const isFirstBlood =
      firstBloodId === row.id
        ? true
        : Boolean(
            combat.first_blood ?? combat.firstblood ?? misc.firstblood ?? false,
          );

    const stats = emptyStats();
    stats.combat = {
      ...stats.combat,
      kda: kdaString,
      largestKillingSpree:
        numericFromString(numericInput(combat.largest_killing_spree), 0) ?? 0,
      largestMultiKill:
        numericFromString(numericInput(combat.largest_multi_kill), 0) ?? 0,
      crowdControlScore:
        numericFromString(numericInput(combat.crowd_control_score), 0) ?? 0,
      firstblood: isFirstBlood,
    };
    stats.damageDealt = {
      ...stats.damageDealt,
      totalToChampions:
        numericFromString(numericInput(damage.total_to_champions), 0) ?? 0,
      physicalToChampions:
        numericFromString(numericInput(damage.physical_to_champions), 0) ?? 0,
      magicToChampions:
        numericFromString(numericInput(damage.magic_to_champions), 0) ?? 0,
      trueToChampions:
        numericFromString(numericInput(damage.true_to_champions), 0) ?? 0,
      totalDealt: numericFromString(numericInput(damage.total_dealt), 0) ?? 0,
      physicalDealt:
        numericFromString(numericInput(damage.physical_dealt), 0) ?? 0,
      magicDealt: numericFromString(numericInput(damage.magic_dealt), 0) ?? 0,
      trueDealt: numericFromString(numericInput(damage.true_dealt), 0) ?? 0,
      largestCriticalStrike:
        numericFromString(numericInput(damage.largest_critical_strike), 0) ?? 0,
      totalDamageToTurrets:
        numericFromString(numericInput(damage.total_damage_to_turrets), 0) ?? 0,
      totalDamageToObjectives:
        numericFromString(numericInput(damage.total_damage_to_objectives), 0) ??
        0,
    };
    stats.damageTakenAndHealed = {
      ...stats.damageTakenAndHealed,
      damageHealed:
        numericFromString(numericInput(taken.damage_healed), 0) ?? 0,
      damageTaken: numericFromString(numericInput(taken.damage_taken), 0) ?? 0,
      physicalDamageTaken:
        numericFromString(numericInput(taken.physical_damage_taken), 0) ?? 0,
      magicDamageTaken:
        numericFromString(numericInput(taken.magic_damage_taken), 0) ?? 0,
      trueDamageTaken:
        numericFromString(numericInput(taken.true_damage_taken), 0) ?? 0,
      selfMitigatedDamage:
        numericFromString(numericInput(taken.self_mitigated_damage), 0) ?? 0,
    };
    stats.vision = {
      ...stats.vision,
      visionScore: numericFromString(numericInput(vision.vision_score), 0) ?? 0,
      wardsPlaced: numericFromString(numericInput(vision.wards_placed), 0) ?? 0,
      wardsDestroyed:
        numericFromString(numericInput(vision.wards_destroyed), 0) ?? 0,
      controlWardsPurchased:
        numericFromString(numericInput(vision.control_wards_purchased), 0) ?? 0,
    };
    stats.incomeAndMinions = {
      ...stats.incomeAndMinions,
      goldEarned:
        numericFromString(
          numericInput(income.gold_earned),
          numericFromString(row.gold, 0) ?? 0,
        ) ?? 0,
      goldSpent: numericFromString(numericInput(income.gold_spent), 0) ?? 0,
      minionsKilled:
        numericFromString(
          numericInput(income.minions_killed),
          numericFromString(row.cs, 0) ?? 0,
        ) ?? 0,
      neutralMinionsKilled:
        numericFromString(numericInput(income.neutral_minions_killed), 0) ?? 0,
      neutralMinionsKilledInTeamJungle:
        numericFromString(
          numericInput(income.neutral_minions_killed_in_team_jungle),
          0,
        ) ?? 0,
      neutralMinionsKilledInEnemyJungle:
        numericFromString(
          numericInput(income.neutral_minions_killed_in_enemy_jungle),
          0,
        ) ?? 0,
    };
    stats.misc = {
      ...stats.misc,
      towersDestroyed:
        numericFromString(numericInput(misc.towers_destroyed), 0) ?? 0,
      inhibitorsDestroyed:
        numericFromString(numericInput(misc.inhibitors_destroyed), 0) ?? 0,
    };

    return {
      id: row.id,
      slot: row.slot,
      team: toSideLabel(row.team),
      summoner:
        row.summoner ||
        (typeof assigned.summoner === 'string' ? assigned.summoner : ''),
      champion:
        row.champion ||
        (typeof assigned.champion === 'string' ? assigned.champion : ''),
      k,
      d,
      a,
      kdaRatio: 0,
      damageToChamps: stats.damageDealt.totalToChampions,
      damageShare: 0,
      cs: stats.incomeAndMinions.minionsKilled,
      csPerMin: 0,
      gold: stats.incomeAndMinions.goldEarned,
      goldShare: 0,
      visionScore: stats.vision.visionScore,
      objectiveDamage: stats.damageDealt.totalDamageToObjectives,
      towersDestroyed: stats.misc.towersDestroyed,
      inhibitorsDestroyed: stats.misc.inhibitorsDestroyed,
      stats,
    };
  });
}

export function toObjectiveRecord(
  objectives: TeamObjectives | undefined,
): Record<ObjectiveKind, number> {
  const record: Record<ObjectiveKind, number> = {
    towers: 0,
    inhibitors: 0,
    barons: 0,
    dragons: 0,
    heralds: 0,
    grubs: 0,
  };
  MATCH_OBJECTIVE_KEYS.forEach((key) => {
    const legacyValue =
      key === 'grubs'
        ? (
            objectives as
              | (TeamObjectives & { elders_or_grubs?: string })
              | undefined
          )?.elders_or_grubs
        : undefined;
    record[key] = numericFromString(objectives?.[key] ?? legacyValue, 0) ?? 0;
  });
  return record;
}

export function buildEditableTeams(params: {
  editablePlayers: EditablePlayer[];
  teamNames: Record<TeamSide, string>;
  teamDisplayNames: Record<TeamSide, string>;
  teamObjectives: Record<TeamSide, TeamObjectives>;
}): { blue: TeamSummary; red: TeamSummary } {
  const { editablePlayers, teamNames, teamDisplayNames, teamObjectives } =
    params;
  const bySide: Record<TeamSide, EditablePlayer[]> = {
    blue: [],
    red: [],
  };
  editablePlayers.forEach((p) => {
    const side: TeamSide = p.team === 'Blue Side' ? 'blue' : 'red';
    bySide[side].push(p);
  });

  const makeTeam = (side: TeamSide): TeamSummary => {
    const list = bySide[side];
    const totals = list.reduce(
      (acc, p) => {
        acc.kills += p.k;
        acc.deaths += p.d;
        acc.assists += p.a;
        acc.gold += p.stats.incomeAndMinions.goldEarned ?? 0;
        acc.damageToChamps += p.stats.damageDealt.totalToChampions ?? 0;
        acc.objDamage += p.stats.damageDealt.totalDamageToObjectives ?? 0;
        acc.vision += p.stats.vision.visionScore ?? 0;
        acc.cs += p.stats.incomeAndMinions.minionsKilled ?? 0;
        return acc;
      },
      {
        kills: 0,
        deaths: 0,
        assists: 0,
        gold: 0,
        damageToChamps: 0,
        objDamage: 0,
        vision: 0,
        cs: 0,
      },
    );
    const sideLabel = side === 'blue' ? 'Blue Side' : 'Red Side';
    const name = teamNames[side];
    const displayName = teamDisplayNames[side]?.trim?.();
    return {
      side: sideLabel,
      name,
      displayName: displayName || undefined,
      shortName: undefined,
      kills: totals.kills,
      deaths: totals.deaths,
      assists: totals.assists,
      gold: totals.gold,
      objectives: toObjectiveRecord(teamObjectives[side]),
      bans: [],
      players: list,
      totalDamageToChamps: totals.damageToChamps,
      totalObjectiveDamage: totals.objDamage,
      totalVisionScore: totals.vision,
      totalCs: totals.cs,
    };
  };

  return {
    blue: makeTeam('blue'),
    red: makeTeam('red'),
  };
}
