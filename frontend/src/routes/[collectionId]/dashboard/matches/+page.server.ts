import type { PageServerLoad } from './$types';
import { countGames, listGamesOffset } from '$lib/server/mongo/games-repository';
import { buildMatchSummary } from '$lib/utils/matches';

export const load: PageServerLoad = async ({ parent, url, setHeaders }) => {
	const parentData = await parent();
	const collectionId = parentData.collection?.collectionId as string | undefined;
	const scopeFilter = parentData.scope;
	const scopeParam = url.searchParams.get('scope') ?? 'all';

	const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
	const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || '10')));
	const skip = (page - 1) * limit;

	const [total, docs] = await Promise.all([
		countGames(collectionId, scopeFilter),
		listGamesOffset(collectionId, scopeFilter, { limit, skip })
	]);

	setHeaders({
		'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400'
	});

	return {
		collection: parentData.collection,
		matches: docs.map(buildMatchSummary),
		page,
		limit,
		total,
		fetchedAt: Date.now(),
		scopeParam
	};
};
