import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  canManageCollectionMembers,
  canManageMatches,
  canManagePickems,
  canManageTournaments,
  canViewCollectionAdminLogs,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

export const load: PageServerLoad = async ({ locals, params }) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const session = locals.session;
  const collectionId = params.collectionId?.trim();
  if (!session || !collectionId) {
    throw redirect(303, '/auth/discord/login');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser) {
    throw error(403, 'Forbidden');
  }

  const landingPath = canManageMatches(permissionUser, collectionId)
    ? 'players'
    : canManageCollectionMembers(permissionUser, collectionId)
      ? 'appearance'
      : canManageTournaments(permissionUser, collectionId) ||
          canManagePickems(permissionUser, collectionId)
        ? 'tournaments'
        : canViewCollectionAdminLogs(permissionUser, collectionId)
          ? 'logs'
          : null;

  if (!landingPath) {
    throw error(403, 'Forbidden');
  }

  throw redirect(303, `/${collectionId}/admin/${landingPath}`);
};
