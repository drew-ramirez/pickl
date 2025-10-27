import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';
import { parseDashboardScope } from '../scope-filter';

export const load: PageServerLoad = async ({ params, parent, url }) => {
	const parentData = await parent();
	const scope = parseDashboardScope(url.searchParams.get('scope'));
	const stats = await loadStats(params.collectionId, scope);

	return {
		collection: parentData.collection,
		tournaments: parentData.tournaments ?? [],
		champions: stats.championDetails,
		championAnalytics: stats.championAnalytics,
		isTournamentScope: scope?.scope === 'tournament'
	};
};
