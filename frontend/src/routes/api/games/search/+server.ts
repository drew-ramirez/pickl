import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { searchGames } from '$lib/server/mongo/games/repository';

const cacheHeaders = {
  'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400',
};

export const GET: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json({ error: 'MongoDB is not configured' }, { status: 503 });
  }

  const url = new URL(event.request.url);
  const query = (url.searchParams.get('q') ?? '').trim();
  const playerFilters = url.searchParams
    .getAll('player')
    .map((v) => v.toLowerCase());
  const championFilters = url.searchParams
    .getAll('champion')
    .map((v) => v.toLowerCase());
  const teamFilters = url.searchParams
    .getAll('team')
    .map((v) => v.toLowerCase());
  const scopeFilters = url.searchParams
    .getAll('scope')
    .map((v) => v.toLowerCase());
  const from = (url.searchParams.get('from') ?? '').trim() || undefined;
  const to = (url.searchParams.get('to') ?? '').trim() || undefined;
  const limit = Math.min(
    25,
    Math.max(1, Number(url.searchParams.get('limit') ?? '10')),
  );
  const collectionFilter =
    (url.searchParams.get('collectionId') ?? '').trim() || undefined;

  let filtered;
  try {
    filtered = await searchGames({
      collectionId: collectionFilter,
      query,
      players: playerFilters,
      champions: championFilters,
      teams: teamFilters,
      scopes: scopeFilters,
      from,
      to,
      limit,
    });
  } catch (error) {
    console.warn('[games-search] Search unavailable', error);
    return json({ error: 'Atlas Search is not available' }, { status: 503 });
  }

  const results = filtered.map(({ _id, ...rest }) => ({
    id: _id?.toString?.() ?? '',
    ...rest,
  }));

  return json({ data: results }, { headers: cacheHeaders });
};
