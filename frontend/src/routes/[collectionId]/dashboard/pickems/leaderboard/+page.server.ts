import type { PageServerLoad } from './$types';
import { listPickemStandings } from '$lib/server/mongo/pickems-repository';
import type { PickemStanding } from '$lib/server/mongo/users-repository';
import { redisAvailable, redisGet, redisSet } from '$lib/server/redis';
import { createVersionedRedisKey, getCacheDomainVersion, logCacheMetric } from '$lib/server/cache';

const STANDINGS_TTL_SECONDS = 10 * 60;
const LEADERBOARD_PAGE_SIZE = 10;

export const load: PageServerLoad = async ({ parent, url }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;
	const pageParam = url.searchParams.get('page');
	const page = Math.max(1, Number(pageParam || '1'));

	let fullStandings: PickemStanding[] = [];

	if (selectedTournamentId) {
		const cacheVersion = await getCacheDomainVersion('pickems', [
			collectionId,
			selectedTournamentId
		]);
		const cacheKey = createVersionedRedisKey(
			'pickems',
			cacheVersion,
			'standings',
			collectionId,
			selectedTournamentId,
			'materialized'
		);

		if (redisAvailable) {
			fullStandings = (await redisGet<PickemStanding[]>(cacheKey)) ?? [];
			if (fullStandings.length) logCacheMetric('pickems', 'hit', cacheKey);
			else logCacheMetric('pickems', 'miss', cacheKey);
		}

		if (!fullStandings.length) {
			fullStandings = await listPickemStandings(collectionId, selectedTournamentId);

			if (redisAvailable && fullStandings.length) {
				void redisSet(cacheKey, fullStandings, { ttlSeconds: STANDINGS_TTL_SECONDS }).catch(
					(err) => {
						console.warn('[pickems] Failed to cache standings', err);
					}
				);
				logCacheMetric('pickems', 'set', cacheKey, { ttlSeconds: STANDINGS_TTL_SECONDS });
			}
		}
	}

	const total = fullStandings.length;
	const totalPages = Math.max(1, Math.ceil(total / LEADERBOARD_PAGE_SIZE));
	const effectivePage = Math.min(page, totalPages);
	const start = (effectivePage - 1) * LEADERBOARD_PAGE_SIZE;
	const paginated = fullStandings.slice(start, start + LEADERBOARD_PAGE_SIZE);

	return {
		...parentData,
		standings: paginated,
		page: effectivePage,
		total,
		totalPages,
		pageSize: LEADERBOARD_PAGE_SIZE
	};
};
