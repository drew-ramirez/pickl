import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listGames } from '$lib/server/mongo/games-repository';

const cacheHeaders = {
	'cache-control': 'public, s-maxage=120, stale-while-revalidate=86400'
};

export const GET: RequestHandler = async (event) => {
	if (!hasMongoConfiguration()) {
		return json({ error: 'MongoDB is not configured' }, { status: 503 });
	}

	const url = new URL(event.request.url);
	const query = (url.searchParams.get('q') ?? '').trim();
	const playerFilters = url.searchParams.getAll('player').map((v) => v.toLowerCase());
	const championFilters = url.searchParams.getAll('champion').map((v) => v.toLowerCase());
	const teamFilters = url.searchParams.getAll('team').map((v) => v.toLowerCase());
	const scopeFilters = url.searchParams.getAll('scope').map((v) => v.toLowerCase());
	const from = (url.searchParams.get('from') ?? '').trim() || undefined;
	const to = (url.searchParams.get('to') ?? '').trim() || undefined;
	const limit = Math.min(25, Math.max(1, Number(url.searchParams.get('limit') ?? '10')));
	const collectionFilter = (url.searchParams.get('collectionId') ?? '').trim() || undefined;

 const all = await listGames();

const filtered = all
  .filter((g) => {
    const meta = g.meta ?? {};
    const date = typeof meta.date === 'string' ? meta.date : null;
    const matchesCollection = collectionFilter
      ? (g.collectionIds ?? []).includes(collectionFilter) || g.leagueId === collectionFilter
      : true;
    const matchesQuery =
      !query || JSON.stringify(g).toLowerCase().includes(query.toLowerCase());
    const teams = Array.isArray(g.teams) ? g.teams : [];
    const players = teams.flatMap((t: any) => Array.isArray(t.players) ? t.players : []);
    const matchesPlayers =
      !playerFilters.length ||
      playerFilters.every((pf) =>
        players.some((p) => typeof p?.summoner === 'string' && p.summoner.toLowerCase().includes(pf))
      );
    const matchesChampions =
      !championFilters.length ||
      championFilters.every((cf) =>
        players.some((p) => typeof p?.champion === 'string' && p.champion.toLowerCase().includes(cf))
      );
    const matchesTeams =
      !teamFilters.length ||
      teamFilters.every((tf) =>
        teams.some((t: any) => {
          const name =
            (t?.displayName ?? t?.shortName ?? t?.name ?? '').toString().toLowerCase();
          return name.includes(tf);
        })
      );
    const matchesScope =
      !scopeFilters.length ||
      scopeFilters.every((sf) => {
        if (sf === 'inhouse' || sf === 'pickup') {
          return (meta.scope ?? g.scope ?? '').toString().toLowerCase() === 'pickup';
        }
        if (sf === 'tournament') {
          const scopeVal = (meta.scope ?? g.scope ?? '').toString().toLowerCase();
          return scopeVal === 'tournament' || !!g.tournamentId;
        }
        return (meta.scope ?? g.scope ?? '').toString().toLowerCase().includes(sf);
      });
    const matchesFrom = !from || (date && date >= from);
    const matchesTo = !to || (date && date <= to);
    return (
      matchesCollection &&
      matchesQuery &&
      matchesPlayers &&
      matchesChampions &&
      matchesTeams &&
      matchesScope &&
      matchesFrom &&
      matchesTo
    );
   })
   .sort((a, b) => {
     const ad = a.meta?.date ?? '';
     const bd = b.meta?.date ?? '';
     return bd.localeCompare(ad);
   })
   .slice(0, limit);

 const results = filtered.map(({ _id, ...rest }) => ({ id: _id?.toString?.() ?? '', ...rest }));

	return json({ data: results }, { headers: cacheHeaders });
};
