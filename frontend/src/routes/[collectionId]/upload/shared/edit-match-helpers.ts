import { applyOverridesToPayload } from './editor-helpers';
import type { MatchSummary, PlayerLine, Side } from '$lib/types/matches';
import type {
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from '../screenshot-import/types';

export type EditableMatchPlayer = PlayerLine & { id: string; slot: number };
export type MatchOption = { id: string; label: string };
export type EditedFieldsById = Record<
  string,
  Record<string, { before: any; after: any }>
>;

export const toTeamSide = (name: string): TeamSide =>
  name === 'Red Side' ? 'red' : 'blue';

export const toTeamObjectivesStrings = (
  obj?: Record<string, number>,
): TeamObjectives => ({
  towers: String(obj?.towers ?? ''),
  inhibitors: String(obj?.inhibitors ?? ''),
  barons: String(obj?.barons ?? ''),
  dragons: String(obj?.dragons ?? ''),
  heralds: String(obj?.heralds ?? ''),
  grubs: String(obj?.grubs ?? obj?.elders_or_grubs ?? obj?.elders ?? ''),
});

export function normalizeEditableSlots(
  current: EditableMatchPlayer[],
): EditableMatchPlayer[] {
  const bySide: Record<Side, EditableMatchPlayer[]> = {
    'Blue Side': [],
    'Red Side': [],
  };
  current.forEach((p) => bySide[p.team].push(p));
  const resorted: EditableMatchPlayer[] = [];
  (['Blue Side', 'Red Side'] as const).forEach((side) => {
    const sorted = bySide[side]
      .sort((a, b) => a.slot - b.slot || a.summoner.localeCompare(b.summoner))
      .map((p, idx) => ({ ...p, slot: idx + 1 }));
    resorted.push(...sorted);
  });
  return resorted;
}

export function formatGameLabel(g: any) {
  const date = g?.meta?.date ?? '';
  const teams = Array.isArray(g?.teams) ? g.teams : [];
  const left = teams[0]?.displayName || teams[0]?.name || 'Team 1';
  const right = teams[1]?.displayName || teams[1]?.name || 'Team 2';
  const score =
    teams[0]?.kills_deaths_assists?.[0] && teams[1]?.kills_deaths_assists?.[0]
      ? `${teams[0].kills_deaths_assists[0]}-${teams[1].kills_deaths_assists[0]}`
      : '';
  return [date, `${left} vs ${right}`, score].filter(Boolean).join(' · ');
}

export function extractGameOptions(games: any[]): MatchOption[] {
  return (games ?? []).map((g: any) => ({
    id: g.id ?? g._id ?? '',
    label: formatGameLabel(g),
  }));
}

const toNumber = (v: unknown) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim().length) {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

export function buildPlayerStatAssignments(players: EditableMatchPlayer[]) {
  return Object.fromEntries(
    players.flatMap((p) => {
      const combat = p.stats.combat;
      const dmg = p.stats.damageDealt;
      const taken = p.stats.damageTakenAndHealed;
      const vision = p.stats.vision;
      const income = p.stats.incomeAndMinions;
      const misc = p.stats.misc;
      const firstBloodFlag =
        typeof (combat as any).firstblood === 'string'
          ? (combat as any).firstblood === 'true'
          : Boolean((combat as any).firstblood);
      const payload = {
        team: p.team,
        summoner: p.summoner,
        champion: p.champion,
        ...(p.identity ? { identity: { ...p.identity } } : {}),
        combat: {
          kda: combat.kda,
          largest_killing_spree: toNumber(combat.largestKillingSpree),
          largest_multi_kill: toNumber(combat.largestMultiKill),
          crowd_control_score: toNumber(combat.crowdControlScore),
          first_blood: firstBloodFlag,
          first_blood_kill: firstBloodFlag,
        },
        damage_dealt: {
          total_to_champions: toNumber(dmg.totalToChampions),
          physical_to_champions: toNumber(dmg.physicalToChampions),
          magic_to_champions: toNumber(dmg.magicToChampions),
          true_to_champions: toNumber(dmg.trueToChampions),
          total_dealt: toNumber(dmg.totalDealt),
          physical_dealt: toNumber(dmg.physicalDealt),
          magic_dealt: toNumber(dmg.magicDealt),
          true_dealt: toNumber(dmg.trueDealt),
          largest_critical_strike: toNumber(dmg.largestCriticalStrike),
          total_damage_to_turrets: toNumber(dmg.totalDamageToTurrets),
          total_damage_to_objectives: toNumber(dmg.totalDamageToObjectives),
        },
        damage_taken_and_healed: {
          damage_healed: toNumber(taken.damageHealed),
          damage_taken: toNumber(taken.damageTaken),
          physical_damage_taken: toNumber(taken.physicalDamageTaken),
          magic_damage_taken: toNumber(taken.magicDamageTaken),
          true_damage_taken: toNumber(taken.trueDamageTaken),
          self_mitigated_damage: toNumber(taken.selfMitigatedDamage),
        },
        vision: {
          vision_score: toNumber(vision.visionScore),
          wards_placed: toNumber(vision.wardsPlaced),
          wards_destroyed: toNumber(vision.wardsDestroyed),
          control_wards_purchased: toNumber(vision.controlWardsPurchased),
        },
        income_and_minions: {
          gold_earned: toNumber(income.goldEarned),
          gold_spent: toNumber(income.goldSpent),
          minions_killed: toNumber(income.minionsKilled),
          neutral_minions_killed: toNumber(income.neutralMinionsKilled),
          neutral_minions_killed_in_team_jungle: toNumber(
            income.neutralMinionsKilledInTeamJungle,
          ),
          neutral_minions_killed_in_enemy_jungle: toNumber(
            income.neutralMinionsKilledInEnemyJungle,
          ),
        },
        misc: {
          towers_destroyed: toNumber(misc.towersDestroyed),
          inhibitors_destroyed: toNumber(misc.inhibitorsDestroyed),
          firstblood: firstBloodFlag,
        },
      };

      return [[p.id, payload]];
    }),
  );
}

export function buildPlayerRows(players: EditableMatchPlayer[]): PlayerRow[] {
  return players.map((p) => ({
    id: p.id,
    team: toTeamSide(p.team),
    slot: p.slot,
    champion: p.champion,
    summoner: p.summoner,
    kda: p.stats.combat.kda ?? `${p.k}/${p.d}/${p.a}`,
    cs: String(p.stats.incomeAndMinions.minionsKilled ?? ''),
    gold: String(p.stats.incomeAndMinions.goldEarned ?? ''),
    damage: String(p.stats.damageDealt.totalToChampions ?? ''),
  }));
}

export function buildMatchEditPayload(params: {
  rawGame: Record<string, any>;
  currentMatch: MatchSummary;
  players: EditableMatchPlayer[];
  teamObjectives: Record<TeamSide, TeamObjectives>;
  collectionId: string;
}) {
  const { rawGame, currentMatch, players, teamObjectives, collectionId } =
    params;
  const playerStatAssignments = buildPlayerStatAssignments(players);
  const playerRows = buildPlayerRows(players);
  const rawTeams = Array.isArray(rawGame?.teams) ? rawGame.teams : [];
  const rawBlue = rawTeams[0] ?? null;
  const rawRed = rawTeams[1] ?? null;

  const payload = applyOverridesToPayload({
    basePayload: rawGame,
    players: playerRows,
    playerStatAssignments,
    teamNames: {
      blue: rawBlue?.name ?? currentMatch.blue.name,
      red: rawRed?.name ?? currentMatch.red.name,
    },
    teamDisplayNames: {
      blue:
        rawBlue?.displayName ??
        currentMatch.blue.displayName ??
        currentMatch.blue.name,
      red:
        rawRed?.displayName ??
        currentMatch.red.displayName ??
        currentMatch.red.name,
    },
    teamObjectives: {
      blue: teamObjectives.blue,
      red: teamObjectives.red,
    },
    firstBloodId: null,
  });

  if (collectionId) {
    payload.collectionId = collectionId;
  }
  delete payload.collectionIds;
  delete payload.leagueId;

  return payload;
}

const friendlyLabels: Record<string, string> = {
  'combat.kda': 'KDA',
  'combat.largestKillingSpree': 'largestKillingSpree',
  'combat.largestMultiKill': 'largestMultiKill',
  'combat.crowdControlScore': 'crowdControlScore',
  'combat.firstblood': 'firstBlood',
  'damageDealt.totalToChampions': 'totalToChamps',
  'damageDealt.physicalToChampions': 'physicalToChamps',
  'damageDealt.magicToChampions': 'magicToChamps',
  'damageDealt.trueToChampions': 'trueToChamps',
  'damageDealt.totalDealt': 'totalDealt',
  'damageDealt.physicalDealt': 'physicalDealt',
  'damageDealt.magicDealt': 'magicDealt',
  'damageDealt.trueDealt': 'trueDealt',
  'damageDealt.largestCriticalStrike': 'largestCrit',
  'damageDealt.totalDamageToTurrets': 'dmgToTurrets',
  'damageDealt.totalDamageToObjectives': 'dmgToObjectives',
  'damageTakenAndHealed.damageTaken': 'damageTaken',
  'damageTakenAndHealed.physicalDamageTaken': 'physicalTaken',
  'damageTakenAndHealed.magicDamageTaken': 'magicTaken',
  'damageTakenAndHealed.trueDamageTaken': 'trueTaken',
  'damageTakenAndHealed.selfMitigatedDamage': 'selfMitigated',
  'damageTakenAndHealed.damageHealed': 'damageHealed',
  'vision.visionScore': 'visionScore',
  'vision.wardsPlaced': 'wardsPlaced',
  'vision.wardsDestroyed': 'wardsDestroyed',
  'vision.controlWardsPurchased': 'controlWards',
  'incomeAndMinions.goldEarned': 'goldEarned',
  'incomeAndMinions.goldSpent': 'goldSpent',
  'incomeAndMinions.minionsKilled': 'minionsKilled',
  'incomeAndMinions.neutralMinionsKilled': 'neutralMinions',
  'incomeAndMinions.neutralMinionsKilledInTeamJungle': 'jungleTeam',
  'incomeAndMinions.neutralMinionsKilledInEnemyJungle': 'jungleEnemy',
  'misc.towersDestroyed': 'towersDestroyed',
  'misc.inhibitorsDestroyed': 'inhibitorsDestroyed',
};

export function buildMatchEditLog(params: {
  players: EditableMatchPlayer[];
  editedFieldsById: EditedFieldsById;
}) {
  const { players, editedFieldsById } = params;
  const changeSnippets: string[] = [];
  const changesByPlayer: Record<
    string,
    { field: string; before: any; after: any }[]
  > = {};
  for (const [pid, fields] of Object.entries(editedFieldsById)) {
    const player = players.find((p) => p.id === pid);
    const name = player?.summoner ?? player?.champion ?? pid;
    for (const [field, { before, after }] of Object.entries(fields)) {
      const label = friendlyLabels[field] ?? field;
      const entry = `${name} ${label} ${before ?? 0} -> ${after ?? 0}`;
      if (!changesByPlayer[name]) changesByPlayer[name] = [];
      changesByPlayer[name].push({
        field: label,
        before: before ?? 0,
        after: after ?? 0,
      });
      if (changeSnippets.length < 6) {
        changeSnippets.push(entry);
      }
    }
  }
  const logSummary =
    changeSnippets.length > 0 ? changeSnippets.join(', ') : 'Updated match';

  return {
    logSummary,
    logDetails: Object.entries(changesByPlayer).map(([name, changes]) => ({
      name,
      changes,
    })),
  };
}
