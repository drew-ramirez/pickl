import type { RawPlayer } from './types';

export interface PlayerAccumulator {
  name: string;
  teams: Set<string>;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
  totalDamageToChamps: number;
  totalCs: number;
  totalVisionScore: number;
  totalWardsPlaced: number;
  totalDurationSeconds: number;
  damageShareSum: number;
  damageShareSamples: number;
  goldEarned: number;
  championCounts: Map<string, number>;
}

export interface ChampionAccumulator {
  champion: string;
  picks: number;
  wins: number;
  bans: number;
  totalDamageToChamps: number;
  kills: number;
  deaths: number;
  assists: number;
  totalDurationSeconds: number;
  totalCs: number;
  totalGold: number;
}

export interface TeamPlayerContribution {
  name: string;
  games: number;
  damage: number;
  objectiveDamage: number;
  visionScore: number;
  wardsPlaced: number;
  damageShareSum: number;
  kills: number;
  deaths: number;
  assists: number;
  championCounts: Map<string, number>;
}

export interface TeamAccumulator {
  name: string;
  displayName?: string;
  shortName?: string;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  towers: number;
  dragons: number;
  barons: number;
  objectiveControl: number;
  objectiveGames: number;
  totalDamageToChamps: number;
  totalDamageToObjectives: number;
  totalVisionScore: number;
  totalWardsPlaced: number;
  firstBloods: number;
  firstBloodGames: number;
  playerContributions: Map<string, TeamPlayerContribution>;
}

export function computePlayerGoldPerMin(
  player: RawPlayer,
  gameDurationSeconds: number,
): number {
  const goldEarned = player.income_and_minions?.gold_earned ?? 0;
  const minutes = Math.max(1, gameDurationSeconds / 60);
  return goldEarned / minutes;
}
