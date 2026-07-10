import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  getUserTournamentPickems,
  saveUserPickems,
} from '$lib/server/mongo/pickems/repository';
import {
  canSubmitPickems,
  getPermissionUserForSession,
  getUserCollectionPermission,
  hasCollectionAccess as userHasCollectionAccess,
} from '$lib/server/auth/collection-authorization';
import type { SaveUserPickemsInput } from '$lib/types/pickems';

const INVALID_REQUEST = 400;

export const GET: RequestHandler = async (event) => {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const collectionId = event.params.collectionId ?? 'default';
  const tournamentId = event.url.searchParams.get('tournamentId')?.trim();
  if (!tournamentId) {
    throw error(INVALID_REQUEST, 'tournamentId is required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  const hasAccess =
    Boolean(
      permissionUser && userHasCollectionAccess(permissionUser, collectionId),
    ) ||
    Boolean(
      permissionUser &&
        getUserCollectionPermission(permissionUser, collectionId),
    );
  if (!hasAccess) {
    throw error(403, 'You do not have access to this collection.');
  }

  const tournamentEntry = await getUserTournamentPickems(
    collectionId,
    tournamentId,
    session.userId,
  );

  return json({
    data: {
      stageId: tournamentEntry?.knockouts?.stageId ?? null,
      picks: tournamentEntry?.knockouts?.picks ?? [],
    },
  });
};

export const POST: RequestHandler = async (event) => {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const collectionId = event.params.collectionId ?? 'default';
  let body: { tournamentId?: string; stageId?: string | null; picks?: unknown };
  try {
    body = (await event.request.json()) as typeof body;
  } catch {
    throw error(INVALID_REQUEST, 'Request body must be valid JSON.');
  }

  const tournamentId =
    typeof body.tournamentId === 'string' ? body.tournamentId.trim() : '';
  if (!tournamentId.length) {
    throw error(INVALID_REQUEST, 'tournamentId is required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canSubmitPickems(permissionUser, collectionId)) {
    throw error(403, 'Collection pickems permission required.');
  }

  const stageId =
    typeof body.stageId === 'string' && body.stageId.trim().length
      ? body.stageId.trim()
      : null;
  const picks = Array.isArray(body.picks) ? body.picks : [];

  const payload: SaveUserPickemsInput = {
    collectionId,
    tournamentId,
    knockouts: {
      stageId,
      picks: picks
        .map((pick) => {
          if (!pick || typeof pick !== 'object') return null;
          const matchId =
            typeof (pick as { matchId?: string }).matchId === 'string'
              ? (pick as { matchId?: string }).matchId!.trim()
              : '';
          if (!matchId.length) return null;
          const teamIdValue = (pick as { teamId?: string | null }).teamId;
          const teamId =
            typeof teamIdValue === 'string' && teamIdValue.trim().length
              ? teamIdValue.trim()
              : null;
          return { matchId, teamId };
        })
        .filter((pick): pick is { matchId: string; teamId: string | null } =>
          Boolean(pick),
        ),
    },
  };

  const updatedPickems = await saveUserPickems(session.userId, payload);

  const userPickems = updatedPickems ?? [];
  const collectionEntry = userPickems.find(
    (entry) => entry.collectionId === collectionId,
  );
  const tournamentEntry =
    collectionEntry?.tournaments.find(
      (entry) => entry.tournamentId === tournamentId,
    ) ?? null;

  return json({
    data: {
      stageId: tournamentEntry?.knockouts?.stageId ?? stageId,
      picks: tournamentEntry?.knockouts?.picks ?? [],
    },
  });
};
