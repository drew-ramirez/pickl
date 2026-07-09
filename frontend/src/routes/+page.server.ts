import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollections } from '$lib/server/mongo/collections-repository';
import type { CollectionTheme } from '$lib/types/collection-theme';

type LandingCollection = {
	collectionId: string;
	name: string;
	collectionTheme: CollectionTheme | null;
};

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const session = locals.session;

	// Cache the prerendered marketing page at the edge for a day.
	setHeaders({
		'cache-control': 'public, s-maxage=86400, immutable'
	});

	let collections: LandingCollection[] = [];
	if (hasMongoConfiguration()) {
		try {
			const listed = await listCollections();
			collections = listed.map(({ collectionId, name, collectionTheme }) => ({
				collectionId,
				name,
				collectionTheme: collectionTheme ?? null
			}));
		} catch (error) {
			console.warn('[landing] Failed to load collections from MongoDB', error);
		}
	}

	return {
		collections,
		viewer: session
			? {
					id: session.userId,
					username: session.username,
					primaryCollection: session.collections?.[0] ?? null
				}
			: null
	};
};
