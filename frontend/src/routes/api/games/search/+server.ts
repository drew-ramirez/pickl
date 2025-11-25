import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listGames } from '$lib/server/mongo/games-repository';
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

 const all = await listGames();

 const filtered = all
   .filter((g) => {
     const meta = g.meta ?? {};
     const date = typeof meta.date === 'string' ? meta.date : null;
     const matchesQuery =
       !query || JSON.stringify(g).toLowerCase().includes(query.toLowerCase());
     const matchesFrom = !from || (date && date >= from);
     const matchesTo = !to || (date && date <= to);
     return matchesQuery && matchesFrom && matchesTo;
   })
   .sort((a, b) => {
     const ad = a.meta?.date ?? '';
     const bd = b.meta?.date ?? '';
     return bd.localeCompare(ad);
   })
   .slice(0, limit);

 const results = filtered.map(({ _id, ...rest }) => ({ id: _id?.toString?.() ?? '', ...rest }));

	return json({ data: results });
};
