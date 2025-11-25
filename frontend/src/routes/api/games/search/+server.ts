import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { searchGames } from '$lib/server/mongo/games-repository';
import { requireAdmin } from '$lib/server/api/admin-auth';

export const GET: RequestHandler = async (event) => {
	if (!hasMongoConfiguration()) {
		return json({ error: 'MongoDB is not configured' }, { status: 503 });
	}

	requireAdmin(event);

	const url = new URL(event.request.url);
	const query = (url.searchParams.get('q') ?? '').trim();
	const from = (url.searchParams.get('from') ?? '').trim() || undefined;
	const to = (url.searchParams.get('to') ?? '').trim() || undefined;
	const limit = Math.min(25, Math.max(1, Number(url.searchParams.get('limit') ?? '10')));

	const results = await searchGames({ query, from, to, limit });

	return json({ data: results });
};
