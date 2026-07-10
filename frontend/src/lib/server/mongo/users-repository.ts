/**
 * Compatibility facade for the former user repository monolith.
 *
 * New code should import policy, identity, membership, and Pick’Em helpers from
 * their owning modules. This facade intentionally omits the obsolete throwing
 * Pick’Em read/write exports.
 */
export type {
  CollectionPermission,
  CollectionPermissionMap,
  CollectionRole,
} from '$lib/types/collection-permissions';
export type { PickemStanding } from '$lib/types/pickems';

export {
  COLLECTION_ROLES,
  canAssignCollectionRole,
  canManageCollectionMembers,
  canManageMatches,
  canManagePickems,
  canManageTournaments,
  canSubmitPickems,
  canViewCollectionAdminLogs,
  getUserCollectionPermission,
  getUserCollectionRole,
  hasCollectionAccess,
  hasCollectionRoleAtLeast,
  isCollectionRole,
  isUserCollectionAdmin,
  normalizeCollectionPermissions,
  permissionForRole,
} from '$lib/permissions/collection-permissions';

export type {
  UpsertDiscordUserPayload,
  UserDocument,
} from './users/identity-repository';
export {
  ensureUserIndexes,
  getPermissionUserForSession,
  getUserByDiscordUsername,
  getUserById,
  listAdminsForCollections,
  upsertDiscordUser,
} from './users/identity-repository';

export type {
  CollectionMemberSummary,
  PendingCollectionMemberDocument,
  PendingCollectionMemberSummary,
} from './collections/members-repository';
export {
  applyPendingCollectionPermissionsForDiscordUser,
  countCollectionOwners,
  ensurePendingCollectionMemberIndexes,
  listCollectionMembers,
  listPendingCollectionMembers,
  normalizeDiscordUsername,
  setUserCollectionPermission,
  setUserCollectionRole,
  upsertPendingCollectionMemberByUsername,
} from './collections/members-repository';

export { mergePickems, normalizeUserPickems } from './pickems/normalization';
