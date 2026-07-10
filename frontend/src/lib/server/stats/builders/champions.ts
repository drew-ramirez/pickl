import type { ChampionAccumulator } from '../internal-types';
import {
  formatDuration,
  formatNumber,
  formatPercent,
  type ChampionAnalyticsEntry,
  type ChampionDetail,
} from '../types';

export function buildChampionProjections(
  championAccumulators: Map<string, ChampionAccumulator>,
  totalPickOccurrences: number,
  totalGames: number,
): {
  championAnalytics: ChampionAnalyticsEntry[];
  championDetails: ChampionDetail[];
} {
  const stats = Array.from(championAccumulators.values()).map((champion) => {
    const pickRateValue =
      totalPickOccurrences > 0 ? champion.picks / totalPickOccurrences : 0;
    const banRateValue = totalGames > 0 ? champion.bans / totalGames : 0;
    const presenceValue =
      totalGames > 0 ? (champion.picks + champion.bans) / totalGames : 0;
    const winRateValue =
      champion.picks > 0 ? champion.wins / champion.picks : 0;
    const minutesPlayed = champion.totalDurationSeconds / 60;
    return {
      champion: champion.champion,
      picks: champion.picks,
      bans: champion.bans,
      wins: champion.wins,
      losses: Math.max(0, champion.picks - champion.wins),
      pickRateValue,
      banRateValue,
      presenceValue,
      winRateValue,
      kdaValue:
        champion.deaths === 0
          ? Number.POSITIVE_INFINITY
          : (champion.kills + champion.assists) / Math.max(1, champion.deaths),
      averageDurationSeconds:
        champion.picks > 0 ? champion.totalDurationSeconds / champion.picks : 0,
      csPerMinValue: minutesPlayed > 0 ? champion.totalCs / minutesPlayed : 0,
      damagePerMinValue:
        minutesPlayed > 0 ? champion.totalDamageToChamps / minutesPlayed : 0,
      goldPerMinValue:
        minutesPlayed > 0 ? champion.totalGold / minutesPlayed : 0,
    };
  });
  const sorted = stats
    .slice()
    .sort((a, b) => b.presenceValue - a.presenceValue || b.picks - a.picks);
  const championAnalytics = sorted.slice(0, 10).map((champion) => ({
    champion: champion.champion,
    pickRate: formatPercent(champion.pickRateValue),
    banRate: formatPercent(champion.banRateValue),
    winRate: champion.picks > 0 ? formatPercent(champion.winRateValue) : '--',
    presence: formatPercent(champion.presenceValue),
    games: champion.picks,
    primaryRole: '--',
    hot:
      champion.winRateValue >= 0.6 ||
      champion.presenceValue >= 0.5 ||
      champion.pickRateValue >= 0.12 ||
      champion.banRateValue >= 0.25,
  }));
  const championDetails = sorted.map((champion) => ({
    champion: champion.champion,
    picks: champion.picks,
    bans: champion.bans,
    presence: formatPercent(champion.presenceValue),
    presenceValue: champion.presenceValue,
    wins: champion.wins,
    losses: champion.losses,
    winRate: champion.picks > 0 ? formatPercent(champion.winRateValue) : '--',
    kda:
      champion.kdaValue === Number.POSITIVE_INFINITY
        ? 'Perfect'
        : champion.kdaValue.toFixed(1),
    averageGameTime: formatDuration(champion.averageDurationSeconds),
    csPerMin: champion.csPerMinValue.toFixed(1),
    damagePerMin: formatNumber(champion.damagePerMinValue, { decimals: 0 }),
    goldPerMin: formatNumber(champion.goldPerMinValue, { decimals: 0 }),
  }));
  return { championAnalytics, championDetails };
}
