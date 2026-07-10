import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import { collectionPlayerToDraftPlayer } from '$lib/types/collection-player';
import type { DraftMode } from '$lib/utils/inhouse-draft';

export const load: PageServerLoad = async ({ params, url }) => {
  const collectionId = params.collectionId?.trim();
  const initialDraftMode: DraftMode =
    url.searchParams.get('mode') === 'tournament' ? 'tournament' : 'inhouse';
  if (!collectionId || !hasMongoConfiguration()) {
    return { importedPlayers: [], initialDraftMode };
  }

  const importedPlayers = await listCollectionPlayers(collectionId);

  return {
    importedPlayers: importedPlayers.map(collectionPlayerToDraftPlayer),
    initialDraftMode,
  };
};
