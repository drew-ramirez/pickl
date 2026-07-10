import type {
  ChampionAccumulator,
  PlayerAccumulator,
  TeamAccumulator,
  TeamPlayerContribution,
} from './internal-types';

export function average(array: number[]): number {
  if (!array.length) return 0;
  const total = array.reduce((sum, value) => sum + value, 0);
  return total / array.length;
}

export function createPlayerAccumulator(name: string): PlayerAccumulator {
  return {
    name,
    teams: new Set<string>(),
    games: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    totalDamageToChamps: 0,
    totalCs: 0,
    totalVisionScore: 0,
    totalWardsPlaced: 0,
    totalDurationSeconds: 0,
    damageShareSum: 0,
    damageShareSamples: 0,
    goldEarned: 0,
    championCounts: new Map(),
  };
}

export function createChampionAccumulator(
  champion: string,
): ChampionAccumulator {
  return {
    champion,
    picks: 0,
    wins: 0,
    bans: 0,
    totalDamageToChamps: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    totalDurationSeconds: 0,
    totalCs: 0,
    totalGold: 0,
  };
}

export function createTeamAccumulator(name: string): TeamAccumulator {
  return {
    name,
    displayName: undefined,
    shortName: undefined,
    games: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    gold: 0,
    towers: 0,
    dragons: 0,
    barons: 0,
    objectiveControl: 0,
    objectiveGames: 0,
    totalDamageToChamps: 0,
    totalDamageToObjectives: 0,
    totalVisionScore: 0,
    totalWardsPlaced: 0,
    firstBloods: 0,
    firstBloodGames: 0,
    playerContributions: new Map<string, TeamPlayerContribution>(),
  };
}

export function determineWinningTeamIndices(
  teamGoldValues: number[],
): Set<number> {
  const maxGold = Math.max(...teamGoldValues);

  return new Set(
    teamGoldValues
      .map((value, index) => ({ value, index }))
      .filter((entry) => entry.value === maxGold)
      .map((entry) => entry.index),
  );
}
