import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import { collectionPlayerToDraftPlayer } from '$lib/types/collection-player';
import type { DraftMode } from '$lib/utils/inhouse-draft';
import { error } from '@sveltejs/kit';
import { hasCollectionAccess } from '$lib/permissions/collection-permissions';
import {
  getInhouseDraftSession,
  touchInhouseDraftSession,
} from '$lib/server/mongo/draft/inhouse-sessions-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';
import type { InhouseSessionSeed } from '$lib/domain/inhouse-session';

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const collectionId = params.collectionId?.trim();
  const initialDraftMode: DraftMode =
    url.searchParams.get('mode') === 'tournament' ? 'tournament' : 'inhouse';
  const publicId = url.searchParams.get('session')?.trim() || null;
  let inhouseSession: {
    publicId: string;
    seed: InhouseSessionSeed;
  } | null = null;
  if (publicId) {
    if (!locals.session) throw error(401, 'Authentication required.');
    const user = await getUserById(locals.session.userId);
    const session = await getInhouseDraftSession(publicId);
    if (
      !session ||
      session.state !== 'active' ||
      session.collectionId !== collectionId
    ) {
      throw error(404, 'This draft link expired or does not exist.');
    }
    if (!user || !hasCollectionAccess(user, collectionId)) {
      throw error(403, 'You do not have access to this draft.');
    }
    if (!(await touchInhouseDraftSession(publicId))) {
      throw error(404, 'This draft link expired or does not exist.');
    }
    inhouseSession = { publicId: session.publicId, seed: session.seed };
  }
  if (!collectionId || !hasMongoConfiguration()) {
    return { importedPlayers: [], initialDraftMode, inhouseSession };
  }

  const importedPlayers = await listCollectionPlayers(collectionId);

  return {
    importedPlayers: importedPlayers.map(collectionPlayerToDraftPlayer),
    initialDraftMode: inhouseSession ? ('inhouse' as const) : initialDraftMode,
    inhouseSession,
  };
};
