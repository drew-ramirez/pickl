import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';

export const load: PageServerLoad = async ({ params }) => {
	const stats = await loadStats(params.collectionId);

	return {
		champions: stats.championDetails
	};
};
