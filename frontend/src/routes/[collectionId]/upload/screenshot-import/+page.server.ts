import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';

export const load: PageServerLoad = async ({ locals, params }) => {
	const session = locals.session;
	const collectionId = params.collectionId;

	if (!session || !collectionId) {
		throw error(401, 'Authentication required');
	}

	const permission = session.collectionPermissions?.[collectionId];
	if (!permission?.isAdmin) {
		throw error(403, 'You do not have access to this tool');
	}

	let rosterPlayers: Array<{ name: string; teams: string; signatureChampion: string }> = [];
	try {
		const stats = await loadStats(collectionId, undefined, { sections: ['players'] });
		if (Array.isArray(stats?.playerDetails)) {
			rosterPlayers = stats.playerDetails.map((player) => ({
				name: player.name,
				teams: player.teams,
				signatureChampion: player.signatureChampion
			}));
		}
	} catch (err) {
		console.error('[screenshot-import] failed to load player roster', err);
	}

	return { rosterPlayers };
};
