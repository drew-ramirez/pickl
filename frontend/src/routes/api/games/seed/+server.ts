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

	const summary = await seedGamesFromFilesystem();
	const status = summary.errors.length ? 207 : 201;

	return json(summary, { status });
};
