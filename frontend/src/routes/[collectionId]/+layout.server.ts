import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getCollectionById, upsertCollection } from '$lib/server/mongo/collections-repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listTournaments } from '$lib/server/mongo/tournaments-repository';

const FALLBACK_NAME = 'Default Collection';

export const load: LayoutServerLoad = async ({ params }) => {
	const collectionId = params.collectionId ?? 'default';

	if (!hasMongoConfiguration()) {
		return {
			collection: {
				collectionId,
				name: collectionId === 'default' ? FALLBACK_NAME : collectionId
			},
			tournaments: []
		};
	}

	const existing = await getCollectionById(collectionId);
	if (existing) {
		const tournaments = await listTournaments(collectionId);
		return {
			collection: existing,
			tournaments
		};
	}

	if (collectionId === 'default') {
		// Auto-provision a default collection the first time it is accessed.
		const created = await upsertCollection({
			collectionId: 'default',
			name: FALLBACK_NAME
		});
		const tournaments = await listTournaments('default');
		return {
			collection: created,
			tournaments
		};
	}

	throw error(404, `Collection "${collectionId}" not found.`);
};
