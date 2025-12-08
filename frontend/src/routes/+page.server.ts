import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollections } from '$lib/server/mongo/collections-repository';

export const prerender = true;

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const session = locals.session;

	// Cache the prerendered marketing page at the edge for a day.
	setHeaders({
		'cache-control': 'public, s-maxage=86400, immutable'
	});

	let collections: Array<{ collectionId: string; name: string }> = [];
	if (hasMongoConfiguration()) {
		const listed = await listCollections();
		collections = listed.map(({ collectionId, name }) => ({ collectionId, name }));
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
