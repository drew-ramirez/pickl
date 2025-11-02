import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getCollectionById, upsertCollection } from '$lib/server/mongo/collections-repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listTournaments } from '$lib/server/mongo/tournaments-repository';
import { loadCollectionAssets } from '$lib/server/collection-assets';
import { isUserCollectionAdmin } from '$lib/server/mongo/users-repository';

const FALLBACK_NAME = 'Default Collection';

export const load: LayoutServerLoad = async ({ params, locals }) => {
	const collectionId = params.collectionId ?? 'default';
	const session = locals.session;
	const hasCollectionAccess = session?.collections?.includes(collectionId) ?? false;
	const isCollectionAdmin = session ? isUserCollectionAdmin(session, collectionId) : false;
	const viewer = session
		? {
				id: session.userId,
				username: session.username,
				globalName: session.globalName ?? null,
				email: session.email ?? null,
				avatar: session.avatar ?? null,
				collections: session.collections,
				discriminator: session.discriminator ?? null,
				pickems: session.pickems ?? undefined,
				isCollectionAdmin
			}
		: null;

	const assets = await loadCollectionAssets(collectionId);

	if (!hasMongoConfiguration()) {
		return {
			collection: {
				collectionId,
				name: collectionId === 'default' ? FALLBACK_NAME : collectionId
			},
			tournaments: [],
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
		};
	}

	const existing = await getCollectionById(collectionId);
	if (existing) {
		const tournaments = await listTournaments(collectionId);
		return {
			collection: existing,
			tournaments,
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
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
			tournaments,
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
		};
	}

	throw error(404, `Collection "${collectionId}" not found.`);
};
