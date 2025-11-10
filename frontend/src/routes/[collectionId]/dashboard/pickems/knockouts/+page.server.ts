import type { PageServerLoad } from './$types';
import { buildKnockoutBracketSnapshot } from '$lib/server/bracket/build-knockout-snapshot';

export const load: PageServerLoad = async ({ parent }) => {
	const parentData = await parent();
	const collectionId = parentData.collectionId ?? parentData.collection?.collectionId ?? 'default';
	const selectedTournamentId = parentData.selectedTournamentId ?? null;

	if (!selectedTournamentId) {
		return {
			collectionId,
			selectedTournamentId: null,
			selectedTournament: null,
			bracket: null,
			knockoutPicks: null,
			locked: false,
			template: parentData.template ?? null
		};
	}

	const bracket = await buildKnockoutBracketSnapshot({
		collectionId,
		tournamentId: selectedTournamentId
	});

	const autoCloseAt = parentData.template?.autoCloseAt ?? null;
	const locked =
		Boolean(autoCloseAt) && !Number.isNaN(Date.parse(autoCloseAt!))
			? Date.now() >= Date.parse(autoCloseAt!)
			: false;

	return {
		collectionId,
		selectedTournamentId,
		selectedTournament: parentData.selectedTournament ?? null,
		bracket,
		knockoutPicks: parentData.userPickems?.knockouts ?? null,
		template: parentData.template ?? null,
		locked,
		viewer: parentData.viewer ?? null
	};
};
