import type { PageServerLoad } from './$types';
import { getPickEmTemplate } from '$lib/server/mongo/pickems-repository';
import { normalizeUserPickems, listPickemStandings } from '$lib/server/mongo/users-repository';
import type { PickEmTemplateDocument, UserTournamentPickems } from '$lib/types/pickems';

export const load: PageServerLoad = async ({ params, url, parent, locals, fetch }) => {
	const parentData = await parent();
	const collectionId = params.collectionId ?? 'default';
	const tournaments = parentData.tournaments ?? [];

	const requestedTournamentId = url.searchParams.get('tournamentId')?.trim();
	const defaultTournamentId = tournaments[0]?.tournamentId ?? null;
	const selectedTournamentId = requestedTournamentId?.length ? requestedTournamentId : defaultTournamentId;

	let template: PickEmTemplateDocument | null = null;
	let userTournamentPickems: UserTournamentPickems | null = null;

	if (selectedTournamentId) {
		try {
			const response = await fetch(
				`/api/pickems?collectionId=${encodeURIComponent(collectionId)}&tournamentId=${encodeURIComponent(selectedTournamentId)}`
			);

			if (response.ok) {
				const body = (await response.json()) as {
					template: PickEmTemplateDocument | null;
					pickems: UserTournamentPickems | null;
				};
				template = body.template ?? null;
				userTournamentPickems = body.pickems ?? null;
			} else if (response.status === 401 || response.status === 403) {
				template = await getPickEmTemplate(collectionId, selectedTournamentId);
			} else if (response.status !== 404) {
				console.warn(
					`[pickems] GET /api/pickems responded with ${response.status} for ${collectionId}/${selectedTournamentId}`
				);
			}
		} catch (error) {
			console.warn('[pickems] Failed to load pickems via API:', error);
		}

		if (!template) {
			template = await getPickEmTemplate(collectionId, selectedTournamentId);
		}

		if (!userTournamentPickems && locals.session) {
			const pickems = normalizeUserPickems(locals.session.pickems) ?? [];
			const collectionEntry = pickems.find((entry) => entry.collectionId === collectionId);
			userTournamentPickems =
				collectionEntry?.tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ?? null;
		}
	}

	const selectedTournament =
		tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ?? null;
	const standings = selectedTournamentId
		? await listPickemStandings(collectionId, selectedTournamentId)
		: [];

	return {
		collectionId,
		tournaments,
		selectedTournamentId,
		selectedTournament,
		template,
		userPickems: userTournamentPickems,
		viewer: parentData.viewer ?? null,
		hasCollectionAccess: parentData.hasCollectionAccess ?? false,
		standings
	};
};
