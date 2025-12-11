import type { LayoutServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';
import { parseDashboardScope } from './scope-filter';

export const load: LayoutServerLoad = async ({ params, parent, url }) => {
	const parentData = await parent();
	const isPickemsRoute = url.pathname.includes('/pickems');
	const scope = parseDashboardScope(url.searchParams.get('scope'));
	const stats = isPickemsRoute ? null : await loadStats(params.collectionId, scope);
	const pickupSeasons = stats?.pickupSeasons ?? [];

	return {
		collection: parentData.collection,
		tournaments: parentData.tournaments ?? [],
		stats,
		pickupSeasons,
		scope,
		collectionId: params.collectionId ?? 'default'
	};
};
