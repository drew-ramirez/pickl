import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
  env: {},
}));

vi.mock('$lib/server/mongo/client', () => ({
  getDatabase: vi.fn(),
}));

import {
  canAssignCollectionRole,
  canManageMatches,
  canSubmitPickems,
  canViewCollectionAdminLogs,
  getUserCollectionRole,
  normalizeCollectionPermissions,
  permissionForRole,
} from '../../src/lib/permissions/collection-permissions';
import { normalizeDiscordUsername } from '../../src/lib/server/mongo/collections/members-repository';

describe('collection roles', () => {
  it('normalizes explicit roles and legacy admin permissions', () => {
    const permissions = normalizeCollectionPermissions({
      TiewhyTCS: { role: 'manager', isAdmin: false },
      Legacy: { isAdmin: true },
    });

    expect(permissions.TiewhyTCS).toMatchObject({
      role: 'manager',
      isAdmin: false,
      canEditPickems: true,
      canInvite: false,
    });
    expect(permissions.Legacy).toMatchObject({
      role: 'admin',
      isAdmin: true,
      canEditPickems: true,
      canInvite: true,
    });
  });

  it('treats plain collection membership as member access', () => {
    const user = { collections: ['TiewhyTCS'], collectionPermissions: {} };

    expect(getUserCollectionRole(user, 'TiewhyTCS')).toBe('member');
    expect(canSubmitPickems(user, 'TiewhyTCS')).toBe(true);
    expect(canManageMatches(user, 'TiewhyTCS')).toBe(false);
  });

  it('enforces the role hierarchy for operational permissions', () => {
    const manager = {
      collectionPermissions: { TiewhyTCS: permissionForRole('manager') },
    };
    const admin = {
      collectionPermissions: { TiewhyTCS: permissionForRole('admin') },
    };

    expect(canManageMatches(manager, 'TiewhyTCS')).toBe(true);
    expect(canViewCollectionAdminLogs(manager, 'TiewhyTCS')).toBe(false);
    expect(canViewCollectionAdminLogs(admin, 'TiewhyTCS')).toBe(true);
  });

  it('prevents admins from assigning owners or demoting owners', () => {
    expect(
      canAssignCollectionRole({
        actorRole: 'admin',
        targetCurrentRole: 'member',
        nextRole: 'manager',
      }),
    ).toBe(true);
    expect(
      canAssignCollectionRole({
        actorRole: 'admin',
        targetCurrentRole: 'member',
        nextRole: 'owner',
      }),
    ).toBe(false);
    expect(
      canAssignCollectionRole({
        actorRole: 'admin',
        targetCurrentRole: 'owner',
        nextRole: 'admin',
      }),
    ).toBe(false);
  });

  it('normalizes Discord usernames for pending collection grants', () => {
    expect(normalizeDiscordUsername(' @Arker#1234 ')).toBe('arker');
    expect(normalizeDiscordUsername('lets_roll_drew')).toBe('lets_roll_drew');
    expect(normalizeDiscordUsername('   ')).toBeNull();
  });
});
