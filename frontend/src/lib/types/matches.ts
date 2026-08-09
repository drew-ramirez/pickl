// note: this is for my computer visioned version of stat parsing
// may depreciate later
export type Side = 'Blue Side' | 'Red Side';

export interface GamePlayerIdentitySnapshot {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: string;
}

export type ObjectiveKind =
  | 'towers'
  | 'inhibitors'
  | 'barons'
  | 'dragons'
  | 'heralds'
  | 'grubs';

export interface PlayerStatsCombat {
  kda: string;
  largestKillingSpree: number;
  largestMultiKill: number;
  crowdControlScore: number;
  firstblood?: boolean;
}

export interface PlayerStatsDamageDealt {
  totalToChampions: number;
  physicalToChampions: number;
  magicToChampions: number;
  trueToChampions: number;
  totalDealt: number;
  physicalDealt: number;
  magicDealt: number;
  trueDealt: number;
  largestCriticalStrike: number;
  totalDamageToTurrets: number;
  totalDamageToObjectives: number;
}

export interface PlayerStatsDamageTakenAndHealed {
  damageHealed: number;
  damageTaken: number;
  physicalDamageTaken: number;
  magicDamageTaken: number;
  trueDamageTaken: number;
  selfMitigatedDamage: number;
}

export interface PlayerStatsVision {
  visionScore: number;
  wardsPlaced: number;
  wardsDestroyed: number;
  controlWardsPurchased: number;
}

export interface PlayerStatsIncomeAndMinions {
  goldEarned: number;
  goldSpent: number;
  minionsKilled: number;
  neutralMinionsKilled: number;
  neutralMinionsKilledInTeamJungle: number;
  neutralMinionsKilledInEnemyJungle: number;
}

export interface PlayerStatsMisc {
  towersDestroyed: number;
  inhibitorsDestroyed: number;
}

export interface PlayerStats {
  combat: PlayerStatsCombat;
  damageDealt: PlayerStatsDamageDealt;
  damageTakenAndHealed: PlayerStatsDamageTakenAndHealed;
  vision: PlayerStatsVision;
  incomeAndMinions: PlayerStatsIncomeAndMinions;
  misc: PlayerStatsMisc;
}

export interface PlayerLine {
  team: Side;
  summoner: string;
  champion: string;
  identity?: GamePlayerIdentitySnapshot;
  k: number;
  d: number;
  a: number;
  kdaRatio: number;
  damageToChamps: number;
  damageShare: number;
  cs: number;
  csPerMin: number;
  gold: number;
  goldShare: number;
  visionScore: number;
  objectiveDamage: number;
  towersDestroyed: number;
  inhibitorsDestroyed: number;
  stats: PlayerStats;
}

export interface TeamSummary {
  // `side` is the canonical slot (Blue/Red). `name` is the label we render (displayName fallback).
  side: Side;
  name: string;
  displayName?: string;
  shortName?: string;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  objectives: Record<ObjectiveKind, number>;
  bans: string[];
  players: PlayerLine[];

  totalDamageToChamps: number;
  totalObjectiveDamage: number;
  totalVisionScore: number;
  totalCs: number;
}

export interface MatchSummary {
  matchId: string | null;
  map: string;
  queue: string;
  gameTime: string;
  gameMinutes: number;
  dateText: string;
  winner: Side;
  blue: TeamSummary;
  red: TeamSummary;

  mvp?: { team: Side; summoner: string; reason: string };
  topDamage?: { team: Side; summoner: string; amount: number };
  topVision?: { team: Side; summoner: string; score: number };
}
