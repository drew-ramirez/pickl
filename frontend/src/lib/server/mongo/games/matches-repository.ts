import type { WithId } from 'mongodb';
import {
  listGames,
  type GameDocument,
  type GameScopeFilter,
} from './repository';

export interface ListMatchesOptions extends GameScopeFilter {
  limit?: number;
}

export interface ListMatchesResult {
  matches: WithId<GameDocument>[];
  fetchedAt: number;
}

export async function listMatchesByCollection(
  collectionId: string,
  opts: ListMatchesOptions = {},
): Promise<ListMatchesResult> {
  const { limit = 100, scope, tournamentId, tournamentStageId } = opts;

  // reuse listGames so filtering logic stays consistent everywhere
  const games = await listGames(collectionId, {
    scope,
    tournamentId,
    tournamentStageId,
  });

  const trimmed = games.slice(0, Math.max(1, Math.min(limit, 500)));

  return {
    matches: trimmed,
    fetchedAt: Date.now(),
  };
}
