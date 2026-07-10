import type { PageServerLoad } from './$types';
import {
  listPickemStandings,
  type PickemStanding,
} from '$lib/server/mongo/pickems/repository';
import { redisAvailable, redisGet, redisSet } from '$lib/server/redis';
import {
  createVersionedRedisKey,
  getCacheDomainVersion,
  logCacheMetric,
} from '$lib/server/cache';
import {
  PICKEMS_LEADERBOARD_PAGE_SIZE,
  paginatePickemStandings,
} from '$lib/server/pickems/leaderboard';
import { withPerfSpan } from '$lib/server/perf';

const STANDINGS_TTL_SECONDS = 10 * 60;

export const load: PageServerLoad = async (event) =>
  withPerfSpan(
    'route.pickems.leaderboard',
    () => loadPickemsLeaderboardPage(event),
    {
      path: event.url.pathname,
    },
  );

async function loadPickemsLeaderboardPage({
  parent,
  url,
}: Parameters<PageServerLoad>[0]) {
  const parentData = await parent();
  const collectionId =
    parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
  const selectedTournamentId = parentData.selectedTournamentId ?? null;
  const pageParam = url.searchParams.get('page');
  const page = Math.max(1, Number(pageParam || '1'));

  let fullStandings: PickemStanding[] = [];
  let liveLeaderboardUrl: string | null = null;

  if (selectedTournamentId) {
    const cacheVersion = await getCacheDomainVersion('pickems', [
      collectionId,
      selectedTournamentId,
    ]);
    const cacheKey = createVersionedRedisKey(
      'pickems',
      cacheVersion,
      'standings',
      collectionId,
      selectedTournamentId,
      'materialized',
    );

    if (redisAvailable) {
      fullStandings = (await redisGet<PickemStanding[]>(cacheKey)) ?? [];
      if (fullStandings.length) logCacheMetric('pickems', 'hit', cacheKey);
      else logCacheMetric('pickems', 'miss', cacheKey);
    }

    if (!fullStandings.length) {
      fullStandings = await listPickemStandings(
        collectionId,
        selectedTournamentId,
      );

      if (redisAvailable && fullStandings.length) {
        void redisSet(cacheKey, fullStandings, {
          ttlSeconds: STANDINGS_TTL_SECONDS,
        }).catch((err) => {
          console.warn('[pickems] Failed to cache standings', err);
        });
        logCacheMetric('pickems', 'set', cacheKey, {
          ttlSeconds: STANDINGS_TTL_SECONDS,
        });
      }
    }

    liveLeaderboardUrl = createLiveLeaderboardUrl(
      collectionId,
      selectedTournamentId,
      page,
      parentData.scope ?? undefined,
    );
  }

  const pageData = paginatePickemStandings(
    fullStandings,
    page,
    PICKEMS_LEADERBOARD_PAGE_SIZE,
  );

  return {
    ...parentData,
    ...pageData,
    liveLeaderboardUrl,
  };
}

function createLiveLeaderboardUrl(
  collectionId: string,
  tournamentId: string,
  page: number,
  scope?: { scope?: string; tournamentStageId?: string | null } | null,
): string {
  const params = new URLSearchParams({
    tournamentId,
    page: String(page),
  });

  if (scope?.scope) params.set('scope', scope.scope);
  if (scope?.tournamentStageId)
    params.set('tournamentStageId', scope.tournamentStageId);

  return `/api/collections/${encodeURIComponent(collectionId)}/pickems/leaderboard?${params.toString()}`;
}
