import type { PageServerLoad } from './$types';
import { loadPickemsStatus } from '$lib/server/pickems/status/aggregator';

export const load: PageServerLoad = async ({ parent }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const scope = parentData.scope ?? undefined;
	const selectedTournamentId = parentData.selectedTournamentId ?? undefined;
	const scopeFilter =
		scope || selectedTournamentId
			? {
					scope: scope?.scope ?? undefined,
					tournamentId: selectedTournamentId,
					tournamentStageId: scope?.tournamentStageId ?? undefined
				}
			: undefined;

	const status = await loadPickemsStatus(collectionId, scopeFilter, {
		tournament: parentData.selectedTournament ?? null
	});

	return {
		...parentData,
		collectionId,
		selectedTournamentId,
		status
	};
};
