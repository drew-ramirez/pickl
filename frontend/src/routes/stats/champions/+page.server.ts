import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';

export const load: PageServerLoad = async () => {
	const stats = await loadStats();

	return {
		champions: stats.championDetails
	};
};
