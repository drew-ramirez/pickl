import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { serializeCollectionPlayer } from '$lib/types/collection-player';

async function requireManager(
  event: Parameters<RequestHandler>[0],
  collectionId: string,
) {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
}

export const GET: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json({ data: [] });
  }

  const collectionId = event.params.collectionId?.trim();
  if (!collectionId) {
    return json({ error: 'collectionId is required.' }, { status: 400 });
  }

  await requireManager(event, collectionId);

  const players = await listCollectionPlayers(collectionId);
  return json({ data: players.map(serializeCollectionPlayer) });
};
