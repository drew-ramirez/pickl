import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseTournamentDraft } from '$lib/domain/riot-tournament';
import {
  listRiotMatches,
  riotMatchView,
} from '$lib/server/mongo/riot-tournaments-repository';
import { tournamentAvailability } from '$lib/server/riot/tournament-config';
import { createRiotTournamentMatch } from '$lib/server/riot/tournament-service';
import {
  requireTournamentAdmin,
  requireTournamentOrigin,
  tournamentError,
  tournamentJson,
} from '$lib/server/riot/tournament-http';

export const GET: RequestHandler = async ({ params, locals }) => {
  await requireTournamentAdmin(locals, params.collectionId);
  return json(
    {
      availability: tournamentAvailability(),
      data: (await listRiotMatches(params.collectionId)).map(riotMatchView),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
};

export const POST: RequestHandler = async ({ params, locals, request }) => {
  requireTournamentOrigin(request);
  const userId = await requireTournamentAdmin(locals, params.collectionId);
  const availability = tournamentAvailability();
  if (!availability.enabled)
    return json({ error: availability.message }, { status: 503 });
  const body = await tournamentJson(request);
  try {
    const input = parseTournamentDraft(body);
    const match = await createRiotTournamentMatch(
      params.collectionId,
      userId,
      input,
    );
    return json(
      { data: riotMatchView(match) },
      { status: match.status === 'creating' ? 202 : 200 },
    );
  } catch (cause) {
    return tournamentError(cause);
  }
};
