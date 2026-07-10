import type {
  CollectionPermission,
  CollectionPermissionMap,
  CollectionPermissionUser,
  CollectionRole,
} from '$lib/types/collection-permissions';

export const COLLECTION_ROLES: CollectionRole[] = [
  'owner',
  'admin',
  'manager',
  'member',
];

const ROLE_RANK: Record<CollectionRole, number> = {
  member: 0,
  manager: 1,
  admin: 2,
  owner: 3,
};

export function collectionRoleRank(role: CollectionRole): number {
  return ROLE_RANK[role];
}

export function isCollectionRole(value: unknown): value is CollectionRole {
  return (
    typeof value === 'string' &&
    (COLLECTION_ROLES as readonly string[]).includes(value)
  );
}

function roleFromPermission(
  permission: Record<string, unknown>,
): CollectionRole {
  if (isCollectionRole(permission.role)) return permission.role;
  if (permission.isAdmin === true) return 'admin';
  if (permission.canInvite === true) return 'manager';
  return 'member';
}

export function permissionForRole(role: CollectionRole): CollectionPermission {
  const rank = ROLE_RANK[role];
  return {
    role,
    isAdmin: rank >= ROLE_RANK.admin,
    canEditPickems: true,
    canInvite: rank >= ROLE_RANK.admin,
  };
}

export function normalizeCollectionPermissions(
  input: CollectionPermissionMap | undefined,
): CollectionPermissionMap {
  if (!input || typeof input !== 'object') return {};

  const sanitized: CollectionPermissionMap = {};
  for (const [rawKey, permission] of Object.entries(input)) {
    const key = rawKey.trim();
    if (!key.length || !permission || typeof permission !== 'object') continue;

    const fallback = permission as unknown as Record<string, unknown>;
    const role = roleFromPermission(fallback);
    const defaults = permissionForRole(role);
    const legacyAdmin =
      typeof permission.isAdmin === 'boolean' ? permission.isAdmin : false;
    const isAdmin = defaults.isAdmin || legacyAdmin;
    const canEditPickems =
      typeof permission.canEditPickems === 'boolean'
        ? permission.canEditPickems
        : typeof fallback.canEditPickems === 'boolean'
          ? fallback.canEditPickems
          : defaults.canEditPickems;
    const canInvite =
      typeof permission.canInvite === 'boolean'
        ? permission.canInvite
        : typeof fallback.canInvite === 'boolean'
          ? fallback.canInvite
          : defaults.canInvite;

    sanitized[key] = {
      role,
      isAdmin,
      ...(canEditPickems === undefined ? {} : { canEditPickems }),
      ...(canInvite === undefined ? {} : { canInvite }),
    };
  }
  return sanitized;
}

export function getUserCollectionPermission(
  user:
    | Pick<CollectionPermissionUser, 'collectionPermissions'>
    | null
    | undefined,
  collectionId: string,
): CollectionPermission | null {
  if (!user?.collectionPermissions) return null;
  const trimmedId = collectionId.trim();
  if (!trimmedId.length) return null;
  const raw = user.collectionPermissions[trimmedId];
  return raw
    ? (normalizeCollectionPermissions({ [trimmedId]: raw })[trimmedId] ?? null)
    : null;
}

export function getUserCollectionRole(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): CollectionRole | null {
  const permission = getUserCollectionPermission(user, collectionId);
  if (permission?.role) return permission.role;
  const trimmedId = collectionId.trim();
  if (trimmedId && user?.collections?.includes(trimmedId)) return 'member';
  return null;
}

export function hasCollectionAccess(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return Boolean(getUserCollectionRole(user, collectionId));
}

export function hasCollectionRoleAtLeast(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
  minimumRole: CollectionRole,
): boolean {
  const role = getUserCollectionRole(user, collectionId);
  return Boolean(role && ROLE_RANK[role] >= ROLE_RANK[minimumRole]);
}

export function isUserCollectionAdmin(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canViewCollectionAdminLogs(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canManageCollectionMembers(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canManageMatches(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canManageTournaments(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canManagePickems(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canSubmitPickems(
  user: CollectionPermissionUser | null | undefined,
  collectionId: string,
): boolean {
  const permission = getUserCollectionPermission(user, collectionId);
  return (
    hasCollectionAccess(user, collectionId) ||
    Boolean(permission?.canEditPickems)
  );
}

export function canAssignCollectionRole(params: {
  actorRole: CollectionRole | null;
  targetCurrentRole: CollectionRole | null;
  nextRole: CollectionRole | null;
}): boolean {
  const { actorRole, targetCurrentRole, nextRole } = params;
  if (!actorRole || ROLE_RANK[actorRole] < ROLE_RANK.admin) return false;
  if (actorRole === 'owner') return true;
  if (nextRole === 'owner' || targetCurrentRole === 'owner') return false;
  return nextRole === null || ROLE_RANK[nextRole] <= ROLE_RANK.admin;
}
