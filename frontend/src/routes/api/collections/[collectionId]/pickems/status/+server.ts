import { json, type RequestHandler } from '@sveltejs/kit';
import { loadPickemsStatus } from '$lib/server/pickems/status/aggregator';
import type {
  GameScope,
  GameScopeFilter,
} from '$lib/server/mongo/games/repository';

const cacheHeaders = {
  'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400',
};

export const GET: RequestHandler = async ({ params, url }) => {
  const collectionId = params.collectionId;
  const scope = url.searchParams.get('scope') ?? undefined;
  const tournamentId = url.searchParams.get('tournamentId') ?? undefined;
  const tournamentStageId =
    url.searchParams.get('tournamentStageId') ?? undefined;

  const allowedScopes: GameScope[] = ['pickup', 'tournament'];

  const scopeFilter: GameScopeFilter | undefined =
    scope || tournamentId || tournamentStageId
      ? {
          scope:
            scope && allowedScopes.includes(scope as GameScope)
              ? (scope as GameScope)
              : undefined,
          tournamentId: tournamentId ?? undefined,
          tournamentStageId: tournamentStageId ?? undefined,
        }
      : undefined;

  const data = await loadPickemsStatus(collectionId, scopeFilter);
  return json({ data }, { headers: cacheHeaders });
};
