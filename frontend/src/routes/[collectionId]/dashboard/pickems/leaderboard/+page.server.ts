import type { PageServerLoad } from './$types';
import { listPickemStandings } from '$lib/server/mongo/users-repository';
import type { PickemStanding } from '$lib/server/mongo/users-repository';

export const load: PageServerLoad = async ({ parent }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;

	let standings: PickemStanding[] = [];
	if (selectedTournamentId) {
		standings = await listPickemStandings(collectionId, selectedTournamentId);
	}

	return {
		...parentData,
		standings
	};
};
