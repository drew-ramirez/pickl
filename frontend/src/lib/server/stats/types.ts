import type { GameScope, GameScopeFilter } from '../mongo/games/repository';

export type MaybeNumber = number | undefined | null;

export interface RawGame {
  meta?: {
    result?: string | null;
    map?: string | null;
    queue?: string | null;
    game_time?: string | null;
    date?: string | null;
    game_id?: string | null;
  };
  teams?: RawTeam[];
}

export interface RawTeam {
  name?: string | null;
  displayName?: string | null;
  shortName?: string | null;
  kills_deaths_assists?: [MaybeNumber, MaybeNumber, MaybeNumber];
  team_gold_earned_display?: MaybeNumber;
  objectives_from_scoreboard_order?: MaybeNumber[];
  bans?: (string | null | undefined)[];
  players?: RawPlayer[];
}

export interface RawPlayer {
  team?: string | null;
  summoner?: string | null;
  nameReviewStatus?: 'reviewed' | 'pending_review';
  champion?: string | null;
  identity?: {
    puuid: string;
    riotId: string;
    gameName: string;
    tagLine: string;
    platformId: string;
  } | null;
  combat?: {
    kda?: string | null;
    first_blood?: boolean | null;
  };
  damage_dealt?: {
    total_to_champions?: MaybeNumber;
    total_damage_to_objectives?: MaybeNumber;
    total_damage_to_turrets?: MaybeNumber;
  };
  damage_taken_and_healed?: {
    damage_taken?: MaybeNumber;
    damage_healed?: MaybeNumber;
  };
  vision?: {
    vision_score?: MaybeNumber;
    wards_placed?: MaybeNumber;
    wards_destroyed?: MaybeNumber;
    control_wards_purchased?: MaybeNumber;
  };
  income_and_minions?: {
    gold_earned?: MaybeNumber;
    minions_killed?: MaybeNumber;
    neutral_minions_killed?: MaybeNumber;
  };
  misc?: {
    towers_destroyed?: MaybeNumber;
    inhibitors_destroyed?: MaybeNumber;
    first_blood?: boolean | null;
    firstblood?: boolean | null;
  };
}

export function teamTagFromRaw(team: RawTeam): string {
  const label =
    typeof team?.displayName === 'string' && team.displayName.trim().length
      ? team.displayName.trim()
      : typeof team?.shortName === 'string' && team.shortName.trim().length
        ? team.shortName.trim()
        : typeof team?.name === 'string' && team.name.trim().length
          ? team.name.trim()
          : 'Unknown';

  const normalized = label.toLowerCase();
  if (normalized === 'blue side') return 'BS';
  if (normalized === 'red side') return 'RS';

  if (label.length <= 18) return label;

  const initials = label
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
  return initials.length >= 2 ? initials : label.slice(0, 4);
}

export interface OverviewMetric {
  label: string;
  value: string;
  change?: string | null;
  accent: string;
  description?: string;
}

export interface PlayerHighlight {
  name: string;
  team: string;
  games: number;
  kda: string;
  winRate: string;
  damageShare: string;
  csPerMin: string;
  wardsPlaced: string;
  signature: string;
  damagePerGame: string;
}

export interface ChampionAnalyticsEntry {
  champion: string;
  pickRate: string;
  banRate: string;
  winRate: string;
  presence: string;
  games: number;
  primaryRole: string;
  hot: boolean;
}

export interface ChampionDetail {
  champion: string;
  picks: number;
  bans: number;
  presence: string;
  presenceValue: number;
  wins: number;
  losses: number;
  winRate: string;
  kda: string;
  averageGameTime: string;
  csPerMin: string;
  damagePerMin: string;
  goldPerMin: string;
}

export interface PlayerDetail {
  name: string;
  teams: string;
  games: number;
  wins: number;
  losses: number;
  winRate: string;
  kda: string;
  averageGameTime: string;
  csPerMin: string;
  damagePerMin: string;
  goldPerMin: string;
  damageShare: string;
  visionScorePerGame: string;
  wardsPerGame: string;
  signatureChampion: string;
}

export type StatsScopeFilter = GameScopeFilter;

export type StatsSection =
  | 'overview'
  | 'teams'
  | 'playerHighlights'
  | 'players'
  | 'championAnalytics'
  | 'champions'
  | 'timeline'
  | 'pickupSeasons'
  | 'sourceSummary';

export interface TeamSummary {
  name: string;
  displayName?: string;
  shortName?: string;
  record: string;
  winRate: string;
  kda: string;
  avgGold: string;
  damagePerGame: string;
  towersPerGame: string;
  killsPerGame?: string;
  deathsPerGame?: string;
  objectiveDamagePerGame?: string;
  visionScorePerGame?: string;
  wardsPerGame?: string;
  dragonsPerGame?: string;
  baronsPerGame?: string;
  objectiveControlPerGame?: string;
  firstBloodRate?: string;
  roster?: {
    name: string;
    games: number;
    damageShare: string;
    kda: string;
    damagePerGame?: string;
    objectiveDamagePerGame?: string;
    visionScorePerGame?: string;
    wardsPerGame?: string;
    signatureChampion: string;
  }[];
  topPerformers: {
    name: string;
    note: string;
    damageShare?: string;
    kda?: string;
    games?: number;
  }[];
}

export interface MatchTimelineEntry {
  code: string;
  games: string;
  result: string;
  keyMoment: string | null;
  date: string;
  duration: string;
}

export interface StatsPageData {
  overviewMetrics: OverviewMetric[];
  teamSummaries: TeamSummary[];
  playerHighlights: PlayerHighlight[];
  championAnalytics: ChampionAnalyticsEntry[];
  championDetails: ChampionDetail[];
  playerDetails: PlayerDetail[];
  matchTimeline: MatchTimelineEntry[];
  totalGames: number;
  lastUpdated: string | null;
  pickupSeasons?: Array<{ id: string; label: string; games: number }>;
  sourceSummary?: {
    collectionId: string;
    pickupGames: number;
    tournamentGames: number;
    total: number;
    tournamentsByStage: Array<{
      tournamentId: string | null;
      stageId: string | null;
      games: number;
    }>;
  };
}

export interface LoadedGame {
  id: string;
  path: string;
  collectionId: string;
  scope: GameScope;
  tournamentId: string | null;
  tournamentStageId: string | null;
  meta: Required<NonNullable<RawGame['meta']>>;
  teams: RawTeam[];
  players: RawPlayer[];
  durationSeconds: number;
}

export function parseDuration(value: string | null | undefined): number {
  if (!value) return 0;
  const parts = value
    .split(':')
    .map((segment) => Number.parseInt(segment.trim(), 10));

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    if (Number.isFinite(minutes) && Number.isFinite(seconds)) {
      return minutes * 60 + seconds;
    }
  }

  return 0;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--';

  const totalSeconds = Math.round(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

export function parseKda(value: string | null | undefined) {
  const fallback = { kills: 0, deaths: 0, assists: 0 };
  if (!value) return fallback;

  const [kills, deaths, assists] = value
    .split('/')
    .map((segment) => Number.parseInt(segment.trim(), 10));

  return {
    kills: Number.isFinite(kills) ? kills : 0,
    deaths: Number.isFinite(deaths) ? deaths : 0,
    assists: Number.isFinite(assists) ? assists : 0,
  };
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatNumber(
  value: number,
  options: { decimals?: number; compact?: boolean } = {},
): string {
  const { decimals = 0, compact = false } = options;

  if (!Number.isFinite(value)) return '0';

  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    notation: compact ? 'compact' : 'standard',
  });

  return formatter.format(value);
}

export function isObject<T>(value: T | null | undefined): value is T {
  return typeof value === 'object' && value !== null;
}
