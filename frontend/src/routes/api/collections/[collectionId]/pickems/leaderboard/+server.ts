import { error, json, type RequestHandler } from '@sveltejs/kit';
import type {
  GameScope,
  GameScopeFilter,
} from '$lib/server/mongo/games/repository';
import { loadLivePickemsLeaderboard } from '$lib/server/pickems/leaderboard';

const cacheHeaders = {
  'cache-control': 'public, s-maxage=60, stale-while-revalidate=600',
};

function parseScopeFilter(url: URL): GameScopeFilter | undefined {
  const scope = url.searchParams.get('scope') ?? undefined;
  const tournamentId = url.searchParams.get('tournamentId') ?? undefined;
  const tournamentStageId =
    url.searchParams.get('tournamentStageId') ?? undefined;
  const allowedScopes: GameScope[] = ['pickup', 'tournament'];

  if (!scope && !tournamentId && !tournamentStageId) return undefined;

  return {
    scope:
      scope && allowedScopes.includes(scope as GameScope)
        ? (scope as GameScope)
        : undefined,
    tournamentId,
    tournamentStageId,
  };
}

export const GET: RequestHandler = async ({ params, url }) => {
  const collectionId = params.collectionId?.trim();
  const tournamentId = url.searchParams.get('tournamentId')?.trim();
  const page = Math.max(1, Number(url.searchParams.get('page') || '1'));

  if (!collectionId) {
    error(400, 'Missing collection id');
  }

  if (!tournamentId) {
    error(400, 'Missing tournament id');
  }

  const data = await loadLivePickemsLeaderboard({
    collectionId,
    tournamentId,
    scope: parseScopeFilter(url),
    page,
  });

  return json(data, { headers: cacheHeaders });
};
