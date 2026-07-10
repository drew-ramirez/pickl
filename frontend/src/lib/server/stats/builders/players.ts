import type { PlayerAccumulator } from '../internal-types';
import {
  formatDuration,
  formatNumber,
  formatPercent,
  type PlayerDetail,
  type PlayerHighlight,
  type StatsScopeFilter,
} from '../types';

export function buildPlayerHighlightsProjection(
  playerAccumulators: Map<string, PlayerAccumulator>,
  scope?: StatsScopeFilter,
): PlayerHighlight[] {
  const isTournamentScope =
    scope?.scope === 'tournament' ||
    (scope?.scope && scope.scope.toLowerCase().startsWith('tournament'));
  const minimumGames = isTournamentScope ? 3 : 10;

  return Array.from(playerAccumulators.values())
    .map((player) => {
      const gamesPlayed = Math.max(1, player.games);
      const durationMinutes = player.totalDurationSeconds / 60;
      const csPerMinute =
        durationMinutes > 0 ? player.totalCs / durationMinutes : 0;
      const averageDamageShare =
        player.damageShareSamples > 0
          ? player.damageShareSum / player.damageShareSamples
          : 0;
      const kdaNumeric =
        player.deaths === 0
          ? player.kills + player.assists
          : (player.kills + player.assists) / Math.max(1, player.deaths);
      const performanceScore =
        kdaNumeric * 0.6 + averageDamageShare * 2 + player.wins / gamesPlayed;
      const signatureChampion =
        Array.from(player.championCounts.entries()).sort(
          (a, b) => b[1] - a[1],
        )[0]?.[0] ?? '--';
      return {
        name: player.name,
        team: Array.from(player.teams).join(', '),
        games: player.games,
        kda: player.deaths === 0 ? 'Perfect' : kdaNumeric.toFixed(1),
        kdaNumeric,
        performanceScore,
        winRate: formatPercent(player.wins / gamesPlayed),
        damageShare: formatPercent(averageDamageShare),
        csPerMin: csPerMinute.toFixed(1),
        wardsPlaced: (player.totalWardsPlaced / gamesPlayed).toFixed(1),
        signature: signatureChampion,
        damagePerGame: formatNumber(player.totalDamageToChamps / gamesPlayed, {
          decimals: 0,
          compact: true,
        }),
      };
    })
    .filter((player) => player.games >= minimumGames)
    .sort(
      (a, b) =>
        (b.performanceScore ?? 0) - (a.performanceScore ?? 0) ||
        (b.kdaNumeric ?? 0) - (a.kdaNumeric ?? 0),
    )
    .slice(0, 6)
    .map(({ kdaNumeric, performanceScore, ...rest }) => rest);
}

export function buildPlayerDetailsProjection(
  playerAccumulators: Map<string, PlayerAccumulator>,
): PlayerDetail[] {
  const playerStats = Array.from(playerAccumulators.values()).map((player) => {
    const games = Math.max(1, player.games);
    const wins = player.wins;
    const minutesPlayed = player.totalDurationSeconds / 60;
    const damageShareValue =
      player.damageShareSamples > 0
        ? player.damageShareSum / player.damageShareSamples
        : 0;
    return {
      name: player.name,
      teams: Array.from(player.teams).join(', '),
      games: player.games,
      wins,
      losses: Math.max(0, player.games - wins),
      winRateValue: wins / games,
      kdaValue:
        player.deaths === 0
          ? Number.POSITIVE_INFINITY
          : (player.kills + player.assists) / Math.max(1, player.deaths),
      averageDurationSeconds: player.totalDurationSeconds / games,
      csPerMinValue: minutesPlayed > 0 ? player.totalCs / minutesPlayed : 0,
      damagePerMinValue:
        minutesPlayed > 0 ? player.totalDamageToChamps / minutesPlayed : 0,
      goldPerMinValue:
        minutesPlayed > 0 ? player.goldEarned / minutesPlayed : 0,
      damageShareValue,
      visionScorePerGameValue: player.totalVisionScore / games,
      wardsPerGameValue: player.totalWardsPlaced / games,
      signatureChampion:
        Array.from(player.championCounts.entries()).sort(
          (a, b) => b[1] - a[1],
        )[0]?.[0] ?? '--',
    };
  });

  return playerStats
    .slice()
    .sort(
      (a, b) => b.wins - a.wins || b.damagePerMinValue - a.damagePerMinValue,
    )
    .map((player) => ({
      name: player.name,
      teams: player.teams,
      games: player.games,
      wins: player.wins,
      losses: player.losses,
      winRate: formatPercent(player.winRateValue),
      kda:
        player.kdaValue === Number.POSITIVE_INFINITY
          ? 'Perfect'
          : player.kdaValue.toFixed(1),
      averageGameTime: formatDuration(player.averageDurationSeconds),
      csPerMin: player.csPerMinValue.toFixed(1),
      damagePerMin: formatNumber(player.damagePerMinValue, { decimals: 0 }),
      goldPerMin: formatNumber(player.goldPerMinValue, { decimals: 0 }),
      damageShare: formatPercent(player.damageShareValue),
      visionScorePerGame: player.visionScorePerGameValue.toFixed(1),
      wardsPerGame: player.wardsPerGameValue.toFixed(1),
      signatureChampion: player.signatureChampion,
    }));
}
