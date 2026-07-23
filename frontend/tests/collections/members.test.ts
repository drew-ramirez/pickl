import { describe, expect, it, vi } from 'vitest';
import {
  canAssignMemberRole,
  defaultDiscordGrantForm,
  defaultLinkForm,
  memberPeakRank,
  memberPlayerRoles,
  memberStatus,
  personInitial,
  toggleMemberPlayerRole,
  type PersonRow,
} from '../../src/routes/[collectionId]/admin/members/member-helpers';
import { updateMemberRole } from '../../src/routes/[collectionId]/admin/members/members-client';

const row = (patch: Partial<PersonRow> = {}): PersonRow =>
  ({
    key: 'stat:player-one',
    kind: 'stat',
    displayName: 'Player One',
    subtitle: null,
    userId: null,
    pendingUsername: null,
    preferenceKey: 'player-one',
    accessRole: null,
    player: null,
    peakRank: 'Gold',
    primaryRole: 'Top',
    secondaryRole: 'Middle',
    localName: 'Player One',
    games: 4,
    teams: null,
    ...patch,
  }) as PersonRow;

describe('member helpers', () => {
  it('normalizes display, status, and form defaults', () => {
    const pending = row({ kind: 'pending', pendingUsername: 'example' });
    expect(personInitial(pending)).toBe('P');
    expect(memberStatus(pending).label).toBe('Discord pending');
    expect(memberStatus(pending, 'Failed').tone).toBe('danger');
    expect(defaultLinkForm()).toEqual({ riotId: '', platformId: 'NA1' });
    expect(defaultDiscordGrantForm(pending)).toEqual({
      username: 'example',
      role: 'member',
    });
    expect(memberPeakRank(row({ peakRank: null }))).toBe('');
    expect(memberPeakRank(row({ peakRank: 'Unranked' }))).toBe('');
    expect(memberPeakRank(row({ peakRank: 'Master' }))).toBe('Master');
  });

  it('enforces role capability and keeps at most two player roles', () => {
    expect(
      canAssignMemberRole({
        canManageAccessRoles: true,
        viewerRole: 'admin',
        currentRole: 'manager',
        nextRole: 'owner',
      }),
    ).toBe(false);
    expect(memberPlayerRoles(row())).toEqual(['Top', 'Middle']);
    expect(toggleMemberPlayerRole(row(), 'Support')).toEqual([
      'Middle',
      'Support',
    ]);
  });
});

describe('members client', () => {
  it('normalizes successful and failed HTTP results', async () => {
    const successFetch = vi.fn(async () =>
      Response.json({ data: { userId: 'u1', role: 'manager' } }),
    );
    await expect(
      updateMemberRole('summer cup', 'u1', 'manager', successFetch),
    ).resolves.toEqual({
      ok: true,
      data: { userId: 'u1', role: 'manager' },
    });
    expect(successFetch).toHaveBeenCalledWith(
      '/api/collections/summer%20cup/members/u1/role',
      expect.objectContaining({ method: 'PUT' }),
    );

    const failureFetch = vi.fn(async () =>
      Response.json({ error: 'Forbidden' }, { status: 403 }),
    );
    await expect(
      updateMemberRole('summer cup', 'u1', 'admin', failureFetch),
    ).resolves.toEqual({ ok: false, error: 'Forbidden' });
  });
});
