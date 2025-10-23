import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/api/admin-auth';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { seedGamesFromFilesystem } from '$lib/server/mongo/seed';

export const POST: RequestHandler = async (event) => {
	requireAdmin(event);

	if (!hasMongoConfiguration()) {
		return json(
			{ error: 'MongoDB is not configured. Set MONGODB_URI before seeding.' },
			{ status: 503 }
		);
	}

	let body: unknown = null;

	try {
		body = await event.request.json();
	} catch {
		// empty body is fine
	}

	let collectionId: string | undefined;

	if (body && typeof body === 'object') {
		const maybeId = (body as Record<string, unknown>).collectionId;
		if (typeof maybeId === 'string' && maybeId.trim().length) {
			collectionId = maybeId.trim();
		}
	}

	if (!collectionId) {
		const queryId = event.url.searchParams.get('collectionId');
		if (queryId && queryId.trim().length) {
			collectionId = queryId.trim();
		}
	}

	const summary = await seedGamesFromFilesystem(collectionId);
	const status = summary.errors.length ? 207 : 201;

	return json(summary, { status });
};
