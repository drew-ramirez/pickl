import type { PageServerLoad } from './$types';
import { requireTournamentAdmin } from '$lib/server/riot/tournament-http';

export const load: PageServerLoad = async ({ locals, params }) => {
  await requireTournamentAdmin(locals, params.collectionId);
  return { collectionId: params.collectionId };
};
