import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const parentData = await parent();

  return {
    collection: parentData.collection,
    tournaments: parentData.tournaments ?? [],
    stats: parentData.stats,
  };
};
