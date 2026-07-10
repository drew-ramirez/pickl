export type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';

export interface CollectionPermission {
  role?: CollectionRole;
  isAdmin: boolean;
  canEditPickems?: boolean;
  canInvite?: boolean;
}

export type CollectionPermissionMap = Record<string, CollectionPermission>;

export type CollectionPermissionUser = {
  collections?: string[];
  collectionPermissions?: CollectionPermissionMap;
};
