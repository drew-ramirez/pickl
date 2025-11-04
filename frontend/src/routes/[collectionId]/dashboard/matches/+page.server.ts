// routes/[collectionId]/dashboard/matches/+page.server.ts
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listMatchesByCollection } from '$lib/server/mongo/matches-repository';
import { buildMatchSummary } from '$lib/utils/matches';

export const load: PageServerLoad = async ({ parent, params, url }) => {
  // keep parent data (collection, tournaments, etc.)
  const parentData = await parent();

  // default to pickups/inhouses
  const scopeParam = url.searchParams.get('scope');
  const scope = scopeParam === 'tournament' ? 'tournament' : 'pickup';

  if (!hasMongoConfiguration()) {
    return {
      ...parentData,
      matches: [],
      fetchedAt: Date.now()
    };
  }

  const { matches: docs, fetchedAt } = await listMatchesByCollection(params.collectionId, {
    scope,
    limit: 100
  });

  // i normalize docs into summaries for the ui
  const matches = docs.map((doc) => buildMatchSummary(doc));

  return {
    ...parentData,
    matches,
    fetchedAt
  };
};
