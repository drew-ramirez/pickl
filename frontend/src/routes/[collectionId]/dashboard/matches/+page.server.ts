import type { PageServerLoad } from './$types';
import {
  listGamesCursorPage,
  MATCH_SUMMARY_PROJECTION,
} from '$lib/server/mongo/games/repository';
import { buildMatchSummary } from '$lib/utils/matches';
import { redisAvailable, redisGet, redisSet } from '$lib/server/redis';
import {
  createVersionedRedisKey,
  getCacheDomainVersion,
  logCacheMetric,
  normalizeScopeKey,
} from '$lib/server/cache';
import { parseDashboardScope } from '../scope-filter';
import { withPerfSpan } from '$lib/server/perf';

const MATCHES_TTL_SECONDS = 5 * 60;
const MAX_COMPAT_PAGE = 5;

export const load: PageServerLoad = async (event) =>
  withPerfSpan('route.dashboard.matches', () => loadMatchesPage(event), {
    collectionId: event.params.collectionId ?? 'default',
  });

async function loadMatchesPage({
  params,
  parent,
  url,
  setHeaders,
}: Parameters<PageServerLoad>[0]) {
  const parentData = await parent();
  const collectionId = params.collectionId;
  const scopeFilter = parseDashboardScope(url.searchParams.get('scope'));
  const scopeParam = url.searchParams.get('scope') ?? 'all';

  const requestedPage = Math.max(
    1,
    Number(url.searchParams.get('page') || '1'),
  );
  const limit = Math.max(
    1,
    Math.min(50, Number(url.searchParams.get('limit') || '10')),
  );
  const cursor = url.searchParams.get('cursor');
  const canUseCompatOffset =
    !cursor && requestedPage > 1 && requestedPage <= MAX_COMPAT_PAGE;
  const page = cursor ? 1 : canUseCompatOffset ? requestedPage : 1;
  const skip = canUseCompatOffset ? (requestedPage - 1) * limit : 0;
  const cacheVersion = await getCacheDomainVersion('games', [
    collectionId ?? 'default',
  ]);
  const cacheKey = createVersionedRedisKey(
    'matches',
    cacheVersion,
    collectionId ?? 'default',
    normalizeScopeKey(scopeFilter),
    cursor ? `cursor=${cursor}` : `page=${page}`,
    limit,
  );

  type CachedMatches = {
    docs: any[];
    nextCursor: string | null;
    hasMore: boolean;
  };
  let cached: CachedMatches | null = null;

  if (redisAvailable) {
    cached = await redisGet<CachedMatches>(cacheKey);
    if (cached) logCacheMetric('matches', 'hit', cacheKey);
    else logCacheMetric('matches', 'miss', cacheKey);
  }

  let docs: CachedMatches['docs'];
  let nextCursor: string | null;
  let hasMore: boolean;

  if (cached) {
    ({ docs, nextCursor, hasMore } = cached);
  } else {
    ({ docs, nextCursor, hasMore } = await listGamesCursorPage(
      collectionId,
      scopeFilter,
      {
        limit,
        cursor,
        skip,
        projection: MATCH_SUMMARY_PROJECTION,
      },
    ));

    if (redisAvailable) {
      void redisSet(
        cacheKey,
        { docs, nextCursor, hasMore },
        {
          ttlSeconds: MATCHES_TTL_SECONDS,
        },
      ).catch((err) =>
        console.warn('[matches] Failed to cache matches page', err),
      );
      logCacheMetric('matches', 'set', cacheKey, {
        ttlSeconds: MATCHES_TTL_SECONDS,
      });
    }
  }

  setHeaders({
    'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400',
  });

  return {
    collection: parentData.collection,
    matches: docs.map(buildMatchSummary),
    page,
    limit,
    total: docs.length,
    nextCursor,
    hasMore,
    cursor,
    fetchedAt: Date.now(),
    scopeParam,
  };
}
