import type { PageServerLoad } from './$types';
import { countGames, listGamesOffset } from '$lib/server/mongo/games-repository';
import { buildMatchSummary } from '$lib/utils/matches';

export const load: PageServerLoad = async ({ parent, url }) => {
	const parentData = await parent();
	const collectionId = parentData.collection?.collectionId as string | undefined;

	const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
	const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || '10')));
	const skip = (page - 1) * limit;

	const [total, docs] = await Promise.all([
		countGames(collectionId, { scope: 'pickup' }),
		listGamesOffset(collectionId, { scope: 'pickup' }, { limit, skip })
	]);

	return {
		collection: parentData.collection,
		matches: docs.map(buildMatchSummary),
		page,
		limit,
		total,
		fetchedAt: Date.now()
	};
};
