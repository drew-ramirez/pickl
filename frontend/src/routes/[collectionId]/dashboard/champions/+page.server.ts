import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const parentData = await parent();
  const stats = parentData.stats;

  return {
    collection: parentData.collection,
    tournaments: parentData.tournaments ?? [],
    champions: stats?.championDetails ?? [],
    championAnalytics: stats?.championAnalytics ?? [],
  };
};
