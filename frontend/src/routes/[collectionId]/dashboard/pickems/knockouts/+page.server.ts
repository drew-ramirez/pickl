import type { PageServerLoad } from './$types';
import { buildKnockoutBracketSnapshot } from '$lib/server/bracket/build-knockout-snapshot';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';
import type { KnockoutBracketSnapshot } from '$lib/types/knockouts';

const BRACKET_TTL_SECONDS = 10 * 60;

export const load: PageServerLoad = async ({ parent }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;

	if (!selectedTournamentId) {
		return {
			collectionId,
			selectedTournamentId: null,
			selectedTournament: null,
			bracket: null,
			knockoutPicks: null,
			locked: false,
			template: parentData.template ?? null
		};
	}

	const cacheKey = redisKey('pickems', 'bracket', collectionId, selectedTournamentId);
	let bracket: KnockoutBracketSnapshot | null = null;

	if (redisAvailable) {
		bracket = (await redisGet<KnockoutBracketSnapshot>(cacheKey)) ?? null;
		if (bracket) logCache('hit', cacheKey);
		else logCache('miss', cacheKey);
	}

	if (!bracket) {
		bracket = await buildKnockoutBracketSnapshot({
			collectionId,
			tournamentId: selectedTournamentId
		});

		if (redisAvailable && bracket) {
			void redisSet(cacheKey, bracket, { ttlSeconds: BRACKET_TTL_SECONDS }).catch((err) =>
				console.warn('[pickems] Failed to cache bracket snapshot', err)
			);
			logCache('set', cacheKey, { ttlSeconds: BRACKET_TTL_SECONDS });
		}
	}

	const autoCloseAt = parentData.template?.autoCloseAt ?? null;
	const locked =
		Boolean(autoCloseAt) && !Number.isNaN(Date.parse(autoCloseAt!))
			? Date.now() >= Date.parse(autoCloseAt!)
			: false;

	return {
		collectionId,
		selectedTournamentId,
		selectedTournament: parentData.selectedTournament ?? null,
		bracket,
		knockoutPicks: parentData.userPickems?.knockouts ?? null,
		template: parentData.template ?? null,
		locked,
		viewer: parentData.viewer ?? null
	};
};
