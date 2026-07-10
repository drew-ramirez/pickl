import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const parentData = await parent();
  const stats = parentData.stats;
  const scope = parentData.scope;

  return {
    collection: parentData.collection,
    tournaments: parentData.tournaments ?? [],
    players: stats?.playerDetails ?? [],
    isTournamentScope: scope?.scope === 'tournament',
  };
};
