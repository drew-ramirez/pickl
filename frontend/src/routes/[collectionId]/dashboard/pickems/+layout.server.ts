import type { LayoutServerLoad } from './$types';
import { getUserById, normalizeUserPickems } from '$lib/server/mongo/users-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import { getPickEmTemplate } from '$lib/server/mongo/pickems-repository';
import type { PickEmTemplateDocument, UserTournamentPickems } from '$lib/types/pickems';

export const load: LayoutServerLoad = async ({ params, url, parent, locals }) => {
	const parentData = await parent();
	const collectionId = params.collectionId ?? 'default';
	const tournaments = parentData.tournaments ?? [];

	const requestedTournamentId = url.searchParams.get('tournamentId')?.trim();
	const defaultTournamentId = tournaments[0]?.tournamentId ?? null;
	const selectedTournamentId = requestedTournamentId?.length
		? requestedTournamentId
		: defaultTournamentId;

	let template: PickEmTemplateDocument | null = null;
	let userTournamentPickems: UserTournamentPickems | null = null;

	if (selectedTournamentId) {
		template =
			(await getPickEmTemplate(collectionId, selectedTournamentId)) ??
			createDefaultPickemTemplate(collectionId, selectedTournamentId);

		if (locals.session) {
			const user = await getUserById(locals.session.userId);
			const pickems = normalizeUserPickems(user?.pickems) ?? [];
			const collectionEntry = pickems.find((entry) => entry.collectionId === collectionId);
			userTournamentPickems =
				collectionEntry?.tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ??
				null;
		}
	}

	const selectedTournament =
		tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ?? null;

	return {
		collectionId,
		tournaments,
		selectedTournamentId,
		selectedTournament,
		template,
		userPickems: userTournamentPickems,
		viewer: parentData.viewer ?? null,
		hasCollectionAccess: parentData.hasCollectionAccess ?? false,
		standings: []
	};
};
