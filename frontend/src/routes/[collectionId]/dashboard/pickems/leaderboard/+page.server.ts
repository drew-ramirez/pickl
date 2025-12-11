import type { PageServerLoad } from './$types';
import { listPickemStandings } from '$lib/server/mongo/users-repository';
import type { PickemStanding } from '$lib/server/mongo/users-repository';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';

const STANDINGS_TTL_SECONDS = 10 * 60;

export const load: PageServerLoad = async ({ parent }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;

	let standings: PickemStanding[] = [];
	if (selectedTournamentId) {
		const cacheKey = redisKey('pickems', 'standings', collectionId, selectedTournamentId);

		if (redisAvailable) {
			standings = (await redisGet<PickemStanding[]>(cacheKey)) ?? [];
			if (standings.length) logCache('hit', cacheKey);
			else logCache('miss', cacheKey);
		}

		if (!standings.length) {
			standings = await listPickemStandings(collectionId, selectedTournamentId);

			if (redisAvailable && standings.length) {
				void redisSet(cacheKey, standings, { ttlSeconds: STANDINGS_TTL_SECONDS }).catch((err) => {
					console.warn('[pickems] Failed to cache standings', err);
				});
				logCache('set', cacheKey, { ttlSeconds: STANDINGS_TTL_SECONDS });
			}
		}
	}

	return {
		...parentData,
		standings
	};
};
