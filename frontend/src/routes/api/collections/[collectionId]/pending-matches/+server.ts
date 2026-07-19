import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { canManageMatches } from '$lib/permissions/collection-permissions';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  listActivePendingMatches,
  serializePendingMatch,
} from '$lib/server/mongo/pending-matches-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';

export const GET: RequestHandler = async ({ locals, params }) => {
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  const collectionId = params.collectionId?.trim();
  if (!collectionId) throw error(400, 'collectionId is required.');
  if (!locals.session) throw error(401, 'Authentication required.');
  const user = await getUserById(locals.session.userId);
  if (!user || !canManageMatches(user, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
  const pending = await listActivePendingMatches(collectionId);
  return json({ data: pending.map(serializePendingMatch) });
};
