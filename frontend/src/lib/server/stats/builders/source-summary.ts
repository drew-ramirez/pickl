import type { LoadedGame, StatsPageData } from '../types';

export function buildSourceSummaryProjection(
  games: LoadedGame[],
  collectionId: string,
): NonNullable<StatsPageData['sourceSummary']> {
  const summary: NonNullable<StatsPageData['sourceSummary']> = {
    collectionId,
    pickupGames: 0,
    tournamentGames: 0,
    total: games.length,
    tournamentsByStage: [],
  };
  const stageCounts = new Map<
    string,
    { tournamentId: string | null; stageId: string | null; games: number }
  >();
  for (const game of games) {
    if (game.scope !== 'tournament') {
      summary.pickupGames += 1;
      continue;
    }
    summary.tournamentGames += 1;
    const stageKey = `${game.tournamentId ?? 'unknown'}::${game.tournamentStageId ?? 'default'}`;
    const existing = stageCounts.get(stageKey);
    if (existing) existing.games += 1;
    else {
      stageCounts.set(stageKey, {
        tournamentId: game.tournamentId ?? null,
        stageId: game.tournamentStageId ?? null,
        games: 1,
      });
    }
  }
  summary.tournamentsByStage = Array.from(stageCounts.values()).sort((a, b) => {
    const tournamentCompare = (a.tournamentId ?? '').localeCompare(
      b.tournamentId ?? '',
    );
    return tournamentCompare !== 0
      ? tournamentCompare
      : (a.stageId ?? '').localeCompare(b.stageId ?? '');
  });
  return summary;
}
