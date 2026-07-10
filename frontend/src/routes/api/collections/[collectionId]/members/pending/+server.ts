import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  canAssignCollectionRole,
  canManageCollectionMembers,
  getPermissionUserForSession,
  getUserCollectionRole,
  isCollectionRole,
} from '$lib/server/auth/collection-authorization';
import {
  countCollectionOwners,
  normalizeDiscordUsername,
  setUserCollectionRole,
  upsertPendingCollectionMemberByUsername,
} from '$lib/server/mongo/collections/members-repository';
import { getUserByDiscordUsername } from '$lib/server/mongo/users/identity-repository';
import type { CollectionRole } from '$lib/types/collection-permissions';

export const POST: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }

  const collectionId = event.params.collectionId?.trim();
  if (!collectionId) {
    return json({ error: 'collectionId is required.' }, { status: 400 });
  }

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

  let body: { username?: unknown; role?: unknown };
  try {
    body = (await event.request.json()) as typeof body;
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const normalizedUsername = normalizeDiscordUsername(body.username);
  if (!normalizedUsername || typeof body.username !== 'string') {
    return json(
      { error: 'username must be a Discord username.' },
      { status: 400 },
    );
  }

  if (!isCollectionRole(body.role)) {
    return json(
      { error: 'role must be owner, admin, manager, or member.' },
      { status: 400 },
    );
  }
  const nextRole = body.role as CollectionRole;

  const targetUser = await getUserByDiscordUsername(body.username);
  const actorRole = getUserCollectionRole(permissionUser, collectionId);
  const targetCurrentRole = targetUser
    ? getUserCollectionRole(targetUser, collectionId)
    : null;
  if (!canAssignCollectionRole({ actorRole, targetCurrentRole, nextRole })) {
    throw error(403, 'You cannot assign that collection role.');
  }

  if (targetCurrentRole === 'owner' && nextRole !== 'owner') {
    const ownerCount = await countCollectionOwners(collectionId);
    if (ownerCount <= 1) {
      return json(
        { error: 'A collection must keep at least one owner.' },
        { status: 409 },
      );
    }
  }

  if (targetUser) {
    const permission = await setUserCollectionRole(
      targetUser.userId,
      collectionId,
      nextRole,
    );
    return json({
      data: {
        status: 'applied',
        userId: targetUser.userId,
        username: targetUser.username,
        role: nextRole,
        permission,
      },
    });
  }

  const pending = await upsertPendingCollectionMemberByUsername({
    collectionId,
    username: body.username,
    role: nextRole,
    createdBy: permissionUser.userId,
    createdByName: permissionUser.globalName || permissionUser.username,
  });

  if (!pending) {
    return json(
      { error: 'username must be a Discord username.' },
      { status: 400 },
    );
  }

  return json({
    data: {
      status: 'pending',
      pending,
    },
  });
};
