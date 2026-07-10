import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { normalizeCollectionTheme } from '$lib/types/collection-theme';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { updateCollectionTheme } from '$lib/server/mongo/collections/repository';
import {
  canManageCollectionMembers,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

export const PUT: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }

  const collectionId = event.params.collectionId ?? 'default';
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (
    !permissionUser ||
    !canManageCollectionMembers(permissionUser, collectionId)
  ) {
    throw error(403, 'Collection admin permissions are required.');
  }

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const theme = normalizeCollectionTheme(body);
  if (!theme) {
    return json(
      { error: 'Invalid collection theme payload.' },
      { status: 400 },
    );
  }

  const collection = await updateCollectionTheme(collectionId, theme);
  if (!collection) {
    throw error(404, 'Collection not found.');
  }

  return json({
    data: { collectionId, collectionTheme: collection.collectionTheme ?? null },
  });
};
