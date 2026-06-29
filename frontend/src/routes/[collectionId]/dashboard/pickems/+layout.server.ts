import type { LayoutServerLoad } from './$types';
import { getUserById, normalizeUserPickems } from '$lib/server/mongo/users-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import { getPickEmTemplate } from '$lib/server/mongo/pickems-repository';
import type { PickEmTemplateDocument, UserTournamentPickems } from '$lib/types/pickems';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';

const TEMPLATE_TTL_SECONDS = 45 * 60;
const USER_PICKS_TTL_SECONDS = 15 * 60;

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
		const templateKey = redisKey('pickems', 'template', collectionId, selectedTournamentId);
		if (redisAvailable) {
			template = (await redisGet<PickEmTemplateDocument>(templateKey)) ?? null;
			if (template) logCache('hit', templateKey);
			else logCache('miss', templateKey);
		}

		if (!template) {
			template =
				(await getPickEmTemplate(collectionId, selectedTournamentId)) ??
				createDefaultPickemTemplate(collectionId, selectedTournamentId);

			if (redisAvailable) {
				void redisSet(templateKey, template, { ttlSeconds: TEMPLATE_TTL_SECONDS }).catch((err) =>
					console.warn('[pickems] Failed to cache template', err)
				);
				logCache('set', templateKey, { ttlSeconds: TEMPLATE_TTL_SECONDS });
			}
		}

		if (locals.session) {
			const userId = locals.session.userId;
			const userKey = redisKey('pickems', 'user', userId, collectionId, selectedTournamentId);

			if (redisAvailable) {
				userTournamentPickems = (await redisGet<UserTournamentPickems>(userKey)) ?? null;
				if (userTournamentPickems) logCache('hit', userKey);
				else logCache('miss', userKey);
			}

			if (!userTournamentPickems) {
				const user = await getUserById(userId);
				const pickems = normalizeUserPickems(user?.pickems) ?? [];
				const collectionEntry = pickems.find((entry) => entry.collectionId === collectionId);
				userTournamentPickems =
					collectionEntry?.tournaments.find(
						(entry) => entry.tournamentId === selectedTournamentId
					) ?? null;

				if (redisAvailable && userTournamentPickems) {
					void redisSet(userKey, userTournamentPickems, {
						ttlSeconds: USER_PICKS_TTL_SECONDS
					}).catch((err) => console.warn('[pickems] Failed to cache user pickems', err));
					logCache('set', userKey, { ttlSeconds: USER_PICKS_TTL_SECONDS });
				}
			}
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
