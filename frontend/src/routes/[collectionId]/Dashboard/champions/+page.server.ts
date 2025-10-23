import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';

export const load: PageServerLoad = async ({ params, parent }) => {
	const parentData = await parent();
	const stats = await loadStats(params.collectionId);

	return {
		collection: parentData.collection,
		tournaments: parentData.tournaments ?? [],
		champions: stats.championDetails
	};
};
