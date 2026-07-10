import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { getPickEmTemplate } from '$lib/server/mongo/pickems/repository';
import {
  canManagePickems,
  canManageTournaments,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

export const load: PageServerLoad = async ({ locals, params, parent }) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const session = locals.session;
  const collectionId = params.collectionId?.trim();
  if (!session || !collectionId) {
    throw redirect(303, '/auth/discord/login');
  }

  const permissionUser = await getPermissionUserForSession(session);
  const canEditBrackets = permissionUser
    ? canManageTournaments(permissionUser, collectionId)
    : false;
  const canEditPickems = permissionUser
    ? canManagePickems(permissionUser, collectionId)
    : false;
  if (!permissionUser || (!canEditBrackets && !canEditPickems)) {
    throw error(403, 'Forbidden');
  }

  const parentData = await parent();
  const tournaments = parentData.tournaments ?? [];
  const pickemsCloseAtByTournament: Record<string, string | null> = {};

  if (canEditPickems) {
    await Promise.all(
      tournaments.map(async (tournament) => {
        const template = await getPickEmTemplate(
          collectionId,
          tournament.tournamentId,
        );
        pickemsCloseAtByTournament[tournament.tournamentId] =
          template?.autoCloseAt ?? null;
      }),
    );
  }

  return {
    collectionId,
    tournaments,
    canEditBrackets,
    canEditPickems,
    pickemsCloseAtByTournament,
  };
};
