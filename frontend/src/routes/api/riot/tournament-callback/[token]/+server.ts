import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseTournamentCallback } from '$lib/domain/riot-tournament';
import { validTournamentSecret } from '$lib/server/riot/tournament-config';
import { wakeRiotMatch } from '$lib/server/mongo/riot-tournaments-repository';
import {
  tournamentError,
  tournamentJson,
} from '$lib/server/riot/tournament-http';

export const POST: RequestHandler = async ({ params, request }) => {
  if (!validTournamentSecret(params.token, 'callback'))
    throw error(404, 'Not found.');
  const body = await tournamentJson(request);
  try {
    const callback = parseTournamentCallback(body);
    await wakeRiotMatch(callback.code, callback.metadata);
    // Persist before acknowledging Riot. The background worker fetches and verifies all game data.
    return json({ received: true });
  } catch (cause) {
    return tournamentError(cause);
  }
};
