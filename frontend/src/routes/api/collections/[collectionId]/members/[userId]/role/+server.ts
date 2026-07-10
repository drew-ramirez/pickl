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
  setUserCollectionRole,
} from '$lib/server/mongo/collections/members-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';
import type { CollectionRole } from '$lib/types/collection-permissions';

export const PUT: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }

  const collectionId = event.params.collectionId ?? 'default';
  const targetUserId = event.params.userId;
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

  let body: { role?: unknown };
  try {
    body = (await event.request.json()) as typeof body;
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const nextRole =
    body.role === null
      ? null
      : isCollectionRole(body.role)
        ? (body.role as CollectionRole)
        : undefined;
  if (nextRole === undefined) {
    return json(
      { error: 'role must be owner, admin, manager, member, or null.' },
      { status: 400 },
    );
  }

  const targetUser = await getUserById(targetUserId);
  if (!targetUser) {
    throw error(404, 'User not found.');
  }

  const actorRole = getUserCollectionRole(permissionUser, collectionId);
  const targetCurrentRole = getUserCollectionRole(targetUser, collectionId);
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

  const permission = await setUserCollectionRole(
    targetUserId,
    collectionId,
    nextRole,
  );
  return json({
    data: {
      userId: targetUserId,
      role: nextRole,
      permission,
    },
  });
};
