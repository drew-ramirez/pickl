import type { LayoutServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';
import { parseDashboardScope } from './scope-filter';

export const load: LayoutServerLoad = async ({ params, parent, url }) => {
	const parentData = await parent();
	const scope = parseDashboardScope(url.searchParams.get('scope'));
	const stats = await loadStats(params.collectionId, scope);

	// Ensure pickup seasons are available even when viewing a tournament scope
	const pickupSeasons =
		stats.pickupSeasons && stats.pickupSeasons.length
			? stats.pickupSeasons
			: ((await loadStats(params.collectionId, undefined)).pickupSeasons ?? []);

	return {
		collection: parentData.collection,
		tournaments: parentData.tournaments ?? [],
		stats,
		pickupSeasons,
		scope,
		collectionId: params.collectionId ?? 'default'
	};
};
