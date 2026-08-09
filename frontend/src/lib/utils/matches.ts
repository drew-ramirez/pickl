import type {
  MatchSummary,
  TeamSummary,
  PlayerLine,
  ObjectiveKind,
  Side,
  PlayerStats,
} from '$lib/types/matches';

export const OBJECTIVES_ORDER: ObjectiveKind[] = [
  'towers',
  'inhibitors',
  'barons',
  'dragons',
  'heralds',
  'grubs',
];

type NumericInput = number | string | null | undefined;

const isSide = (value: unknown): value is Side =>
  value === 'Blue Side' || value === 'Red Side';

function toNumber(value: NumericInput): number {
  const asNumber = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(asNumber) ? asNumber : 0;
}

export function toDisplayNumber(
  value: NumericInput,
  options?: Intl.NumberFormatOptions,
): string {
  return toNumber(value).toLocaleString(undefined, options);
}

export function toKdaString(k: number, d: number, a: number): string {
  return `${k}/${d}/${a}`;
}

function normalizeKdaString(value: unknown): string {
  return typeof value === 'string' && value.trim().length
    ? value.trim()
    : toKdaString(0, 0, 0);
}

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === 'yes' || normalized === '1')
      return true;
    if (normalized === 'false' || normalized === 'no' || normalized === '0')
      return false;
  }
  if (typeof value === 'number') return value !== 0;
  return Boolean(value);
}

export function toMinutes(hhmmssOrMmss: string): number {
  const parts = (hhmmssOrMmss ?? '0:00').split(':').map((n) => Number(n) || 0);
  if (parts.length === 2) return parts[0] + parts[1] / 60;
  if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
  return 0;
}

export function parseKda(kda: string): { k: number; d: number; a: number } {
  const [k, d, a] = (kda ?? '0/0/0').split('/').map((n) => Number(n) || 0);
  return { k, d, a };
}

function mapObjectives(arr: number[]): Record<ObjectiveKind, number> {
  const out = {} as Record<ObjectiveKind, number>;
  OBJECTIVES_ORDER.forEach((key, i) => (out[key] = Number(arr?.[i] ?? 0)));
  return out;
}

function resolveSide(teamRaw: any): Side {
  if (isSide(teamRaw?.side)) return teamRaw.side;
  if (isSide(teamRaw?.name)) return teamRaw.name;

  const playerSide = (teamRaw?.players ?? []).find((p: any) =>
    isSide(p?.team),
  )?.team;
  if (isSide(playerSide)) return playerSide;

  // fallback to blue so the UI still renders even if side is missing
  return 'Blue Side';
}

function resolveDisplayName(
  teamRaw: any,
  side: Side,
): {
  displayName?: string;
  shortName?: string;
  label: string;
} {
  const displayName =
    typeof teamRaw?.displayName === 'string' &&
    teamRaw.displayName.trim().length
      ? teamRaw.displayName.trim()
      : !isSide(teamRaw?.name) &&
          typeof teamRaw?.name === 'string' &&
          teamRaw.name.trim().length
        ? teamRaw.name.trim()
        : undefined;

  const shortName =
    typeof teamRaw?.shortName === 'string' && teamRaw.shortName.trim().length
      ? teamRaw.shortName.trim()
      : undefined;

  return {
    displayName,
    shortName,
    label: displayName ?? shortName ?? side,
  };
}

function buildPlayerStats(raw: any): PlayerStats {
  const combatKda = normalizeKdaString(raw?.combat?.kda);
  return {
    combat: {
      kda: combatKda,
      largestKillingSpree: toNumber(raw?.combat?.largest_killing_spree),
      largestMultiKill: toNumber(raw?.combat?.largest_multi_kill),
      crowdControlScore: toNumber(raw?.combat?.crowd_control_score),
      firstblood: toOptionalBoolean(
        raw?.combat?.first_blood ??
          raw?.combat?.first_blood_kill ??
          raw?.misc?.firstblood ??
          raw?.misc?.first_blood,
      ),
    },
    damageDealt: {
      totalToChampions: toNumber(raw?.damage_dealt?.total_to_champions),
      physicalToChampions: toNumber(raw?.damage_dealt?.physical_to_champions),
      magicToChampions: toNumber(raw?.damage_dealt?.magic_to_champions),
      trueToChampions: toNumber(raw?.damage_dealt?.true_to_champions),
      totalDealt: toNumber(raw?.damage_dealt?.total_dealt),
      physicalDealt: toNumber(raw?.damage_dealt?.physical_dealt),
      magicDealt: toNumber(raw?.damage_dealt?.magic_dealt),
      trueDealt: toNumber(raw?.damage_dealt?.true_dealt),
      largestCriticalStrike: toNumber(
        raw?.damage_dealt?.largest_critical_strike,
      ),
      totalDamageToTurrets: toNumber(
        raw?.damage_dealt?.total_damage_to_turrets,
      ),
      totalDamageToObjectives: toNumber(
        raw?.damage_dealt?.total_damage_to_objectives,
      ),
    },
    damageTakenAndHealed: {
      damageHealed: toNumber(raw?.damage_taken_and_healed?.damage_healed),
      damageTaken: toNumber(raw?.damage_taken_and_healed?.damage_taken),
      physicalDamageTaken: toNumber(
        raw?.damage_taken_and_healed?.physical_damage_taken,
      ),
      magicDamageTaken: toNumber(
        raw?.damage_taken_and_healed?.magic_damage_taken,
      ),
      trueDamageTaken: toNumber(
        raw?.damage_taken_and_healed?.true_damage_taken,
      ),
      selfMitigatedDamage: toNumber(
        raw?.damage_taken_and_healed?.self_mitigated_damage,
      ),
    },
    vision: {
      visionScore: toNumber(raw?.vision?.vision_score),
      wardsPlaced: toNumber(raw?.vision?.wards_placed),
      wardsDestroyed: toNumber(raw?.vision?.wards_destroyed),
      controlWardsPurchased: toNumber(raw?.vision?.control_wards_purchased),
    },
    incomeAndMinions: {
      goldEarned: toNumber(raw?.income_and_minions?.gold_earned),
      goldSpent: toNumber(raw?.income_and_minions?.gold_spent),
      minionsKilled: toNumber(raw?.income_and_minions?.minions_killed),
      neutralMinionsKilled: toNumber(
        raw?.income_and_minions?.neutral_minions_killed,
      ),
      neutralMinionsKilledInTeamJungle: toNumber(
        raw?.income_and_minions?.neutral_minions_killed_in_team_jungle,
      ),
      neutralMinionsKilledInEnemyJungle: toNumber(
        raw?.income_and_minions?.neutral_minions_killed_in_enemy_jungle,
      ),
    },
    misc: {
      towersDestroyed: toNumber(raw?.misc?.towers_destroyed),
      inhibitorsDestroyed: toNumber(raw?.misc?.inhibitors_destroyed),
    },
  };
}

function teamFromRaw(teamRaw: any, minutes: number): TeamSummary {
  const side = resolveSide(teamRaw);
  const identity = resolveDisplayName(teamRaw, side);

  const [kills, deaths, assists] = teamRaw.kills_deaths_assists ?? [0, 0, 0];
  const gold = Number(teamRaw.team_gold_earned_display ?? 0);

  const players: PlayerLine[] = (teamRaw.players ?? []).map((p: any) => {
    const playerSide = isSide(p.team) ? p.team : side;
    const stats = buildPlayerStats(p);
    const { k, d, a } = parseKda(stats.combat.kda);
    const cs =
      stats.incomeAndMinions.minionsKilled +
      stats.incomeAndMinions.neutralMinionsKilled;

    const pl: PlayerLine = {
      team: playerSide,
      summoner: p.summoner ?? '',
      champion: p.champion ?? '',
      ...(p.identity &&
      typeof p.identity === 'object' &&
      typeof p.identity.puuid === 'string'
        ? {
            identity: {
              puuid: p.identity.puuid,
              riotId: String(p.identity.riotId ?? ''),
              gameName: String(p.identity.gameName ?? ''),
              tagLine: String(p.identity.tagLine ?? ''),
              platformId: String(p.identity.platformId ?? ''),
            },
          }
        : {}),
      k,
      d,
      a,
      kdaRatio: (k + a) / Math.max(1, d),
      damageToChamps: stats.damageDealt.totalToChampions,
      damageShare: 0,
      cs,
      csPerMin: minutes > 0 ? cs / minutes : 0,
      gold: stats.incomeAndMinions.goldEarned,
      goldShare: 0,
      visionScore: stats.vision.visionScore,
      objectiveDamage: stats.damageDealt.totalDamageToObjectives,
      towersDestroyed: stats.misc.towersDestroyed,
      inhibitorsDestroyed: stats.misc.inhibitorsDestroyed,
      stats,
    };
    return pl;
  });

  const totalDamageToChamps = players.reduce((s, p) => s + p.damageToChamps, 0);
  const totalObjectiveDamage = players.reduce(
    (s, p) => s + p.objectiveDamage,
    0,
  );
  const totalVisionScore = players.reduce((s, p) => s + p.visionScore, 0);
  const totalCs = players.reduce((s, p) => s + p.cs, 0);

  players.forEach((p) => {
    p.damageShare =
      totalDamageToChamps > 0 ? p.damageToChamps / totalDamageToChamps : 0;
    p.goldShare = gold > 0 ? p.gold / gold : 0;
  });

  return {
    side,
    name: identity.label,
    displayName: identity.displayName,
    shortName: identity.shortName,
    kills: Number(kills ?? 0),
    deaths: Number(deaths ?? 0),
    assists: Number(assists ?? 0),
    gold,
    objectives: mapObjectives(teamRaw.objectives_from_scoreboard_order ?? []),
    bans: teamRaw.bans ?? [],
    players,
    totalDamageToChamps,
    totalObjectiveDamage,
    totalVisionScore,
    totalCs,
  };
}

export function buildMatchSummary(raw: any): MatchSummary {
  const minutes = toMinutes(raw?.meta?.game_time ?? '0:00');

  const teams = Array.isArray(raw?.teams) ? raw.teams : [];
  const withSides: Array<{ raw: any; side: Side }> = teams.map((t: any) => ({
    raw: t,
    side: resolveSide(t) as Side,
  }));

  const blueRaw =
    withSides.find((t) => t.side === 'Blue Side')?.raw ?? teams[0] ?? {};
  const redRaw =
    withSides.find((t) => t.side === 'Red Side')?.raw ?? teams[1] ?? {};

  const blue = teamFromRaw(blueRaw, minutes);
  const red = teamFromRaw(redRaw, minutes);

  const allPlayers = [...blue.players, ...red.players];
  const topDmg =
    allPlayers.length > 0
      ? allPlayers.reduce((m, p) =>
          p.damageToChamps > m.damageToChamps ? p : m,
        )
      : undefined;
  const topVis =
    allPlayers.length > 0
      ? allPlayers.reduce((m, p) => (p.visionScore > m.visionScore ? p : m))
      : undefined;

  const mvp =
    allPlayers.length > 0
      ? allPlayers
          .map((p) => ({
            p,
            score: p.kdaRatio * 0.6 + p.damageShare * 2 + p.goldShare,
          }))
          .sort((a, b) => b.score - a.score)[0].p
      : undefined;

  const winner: Side =
    raw?.meta?.result === 'Red Side' ? 'Red Side' : 'Blue Side';

  return {
    matchId: raw?.meta?.game_id ?? null,
    map: raw?.meta?.map ?? "Summoner's Rift",
    queue: raw?.meta?.queue ?? 'Custom',
    gameTime: raw?.meta?.game_time ?? '0:00',
    gameMinutes: minutes,
    dateText: raw?.meta?.date ?? '',
    winner,
    blue,
    red,
    mvp: mvp
      ? {
          team: mvp.team,
          summoner: mvp.summoner,
          reason: 'kda + damage + gold share',
        }
      : undefined,
    topDamage: topDmg
      ? {
          team: topDmg.team,
          summoner: topDmg.summoner,
          amount: topDmg.damageToChamps,
        }
      : undefined,
    topVision: topVis
      ? {
          team: topVis.team,
          summoner: topVis.summoner,
          score: topVis.visionScore,
        }
      : undefined,
  };
}
