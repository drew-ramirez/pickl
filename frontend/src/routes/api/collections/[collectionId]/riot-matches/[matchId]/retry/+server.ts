import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  retryRiotMatch,
  riotMatchView,
} from '$lib/server/mongo/riot-tournaments-repository';
import {
  requireTournamentAdmin,
  requireTournamentOrigin,
} from '$lib/server/riot/tournament-http';

export const POST: RequestHandler = async ({ params, locals, request }) => {
  requireTournamentOrigin(request);
  await requireTournamentAdmin(locals, params.collectionId);
  const match = await retryRiotMatch(params.collectionId, params.matchId);
  if (!match)
    throw error(409, 'Only failed live imports with a code can be retried.');
  return json({ data: riotMatchView(match) });
};
