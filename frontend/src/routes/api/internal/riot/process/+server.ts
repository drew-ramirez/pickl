import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validTournamentSecret } from '$lib/server/riot/tournament-config';
import { processNextRiotMatch } from '$lib/server/riot/tournament-service';

export const POST: RequestHandler = async ({ request }) => {
  const auth = request.headers.get('authorization');
  if (
    !auth?.startsWith('Bearer ') ||
    !validTournamentSecret(auth.slice(7), 'job')
  )
    throw error(401, 'Unauthorized.');
  return json({ processed: await processNextRiotMatch() });
};
