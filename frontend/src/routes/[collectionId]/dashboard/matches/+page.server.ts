import type { PageServerLoad } from './$types';
import { countGames, listGamesOffset } from '$lib/server/mongo/games-repository';
import { buildMatchSummary } from '$lib/utils/matches';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';

const MATCHES_TTL_SECONDS = 5 * 60;

export const load: PageServerLoad = async ({ parent, url, setHeaders }) => {
	const parentData = await parent();
	const collectionId = parentData.collection?.collectionId as string | undefined;
	const scopeFilter = parentData.scope;
	const scopeParam = url.searchParams.get('scope') ?? 'all';

	const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
	const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || '10')));
	const skip = (page - 1) * limit;
	const cacheKey = redisKey(
		'matches',
		collectionId ?? 'default',
		scopeFilter?.scope ?? 'all',
		scopeFilter?.tournamentId ?? 'all',
		scopeFilter?.tournamentStageId ?? 'all',
		page,
		limit
	);

	type CachedMatches = { total: number; docs: any[] };
	let cached: CachedMatches | null = null;
	if (redisAvailable) {
		cached = await redisGet<CachedMatches>(cacheKey);
		if (cached) logCache('hit', cacheKey);
		else logCache('miss', cacheKey);
	}

	let total: number;
	let docs: any[];

	if (cached) {
		total = cached.total;
		docs = cached.docs;
	} else {
		[total, docs] = await Promise.all([
			countGames(collectionId, scopeFilter),
			listGamesOffset(collectionId, scopeFilter, { limit, skip })
		]);

		if (redisAvailable) {
			void redisSet(
				cacheKey,
				{ total, docs },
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
		total,
		fetchedAt: Date.now(),
		scopeParam
	};
};
