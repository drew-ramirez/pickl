import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

export const load: PageServerLoad = async ({ locals, params }) => {
  const session = locals.session;
  const collectionId = params.collectionId;

  if (!session || !collectionId) {
    throw error(401, 'Authentication required');
  }

  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'You do not have access to this tool');
  }

  return {};
};
