import type { PageServerLoad } from './$types';
import { listGamesCursorPage, MATCH_SUMMARY_PROJECTION } from '$lib/server/mongo/games-repository';
import { buildMatchSummary } from '$lib/utils/matches';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';

const MATCHES_TTL_SECONDS = 5 * 60;
const MAX_COMPAT_PAGE = 5;

export const load: PageServerLoad = async ({ parent, url, setHeaders }) => {
	const parentData = await parent();
	const collectionId = parentData.collection?.collectionId as string | undefined;
	const scopeFilter = parentData.scope;
	const scopeParam = url.searchParams.get('scope') ?? 'all';

	const requestedPage = Math.max(1, Number(url.searchParams.get('page') || '1'));
	const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || '10')));
	const cursor = url.searchParams.get('cursor');
	const canUseCompatOffset = !cursor && requestedPage > 1 && requestedPage <= MAX_COMPAT_PAGE;
	const page = cursor ? 1 : canUseCompatOffset ? requestedPage : 1;
	const skip = canUseCompatOffset ? (requestedPage - 1) * limit : 0;
	const cacheKey = redisKey(
		'matches',
		collectionId ?? 'default',
		scopeFilter?.scope ?? 'all',
		scopeFilter?.tournamentId ?? 'all',
		scopeFilter?.tournamentStageId ?? 'all',
		cursor ? `cursor=${cursor}` : `page=${page}`,
		limit
	);

	type CachedMatches = { docs: any[]; nextCursor: string | null; hasMore: boolean };
	let cached: CachedMatches | null = null;
	if (redisAvailable) {
		cached = await redisGet<CachedMatches>(cacheKey);
		if (cached) logCache('hit', cacheKey);
		else logCache('miss', cacheKey);
	}

	let docs: any[];
	let nextCursor: string | null;
	let hasMore: boolean;

	if (cached) {
		({ docs, nextCursor, hasMore } = cached);
	} else {
		({ docs, nextCursor, hasMore } = await listGamesCursorPage(collectionId, scopeFilter, {
			limit,
			cursor,
			skip,
			projection: MATCH_SUMMARY_PROJECTION
		}));

		if (redisAvailable) {
			void redisSet(
				cacheKey,
				{ docs, nextCursor, hasMore },
				{
					ttlSeconds: MATCHES_TTL_SECONDS
				}
			).catch((err) => console.warn('[matches] Failed to cache matches page', err));
			logCache('set', cacheKey, { ttlSeconds: MATCHES_TTL_SECONDS });
		}
	}

	setHeaders({
		'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400'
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
		scopeParam
	};
};
