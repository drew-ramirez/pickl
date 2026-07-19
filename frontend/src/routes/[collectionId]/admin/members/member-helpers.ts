import { DEFAULT_RIOT_PLATFORM_ID } from '$lib/types/collection-player';
import type { RiotPlatformId } from '$lib/types/collection-player';
import type { Role } from '$lib/types/player';
import type { PageData } from './$types';

export type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';
export type PersonRow = PageData['people'][number];
export type LinkForm = { riotId: string; platformId: RiotPlatformId };
export type DiscordGrantForm = {
  username: string;
  role: CollectionRole;
};
export type PreferencePatch = Partial<{
  peakRank: string | null;
  lastRank: string | null;
  primaryRole: Role;
  secondaryRole: Role;
  discordUserId: string | null;
}>;
export type MemberStatus = {
  label: string;
  tone: 'neutral' | 'success' | 'danger';
  icon: 'info' | 'success' | 'alert';
};

export const ACCESS_ROLE_OPTIONS: Array<{
  value: CollectionRole;
  label: string;
}> = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'member', label: 'Member' },
];

export const PLAYER_ROLE_OPTIONS: Role[] = [
  'N/A',
  'Top',
  'Jungle',
  'Middle',
  'Bot',
  'Support',
];

const roleRank: Record<CollectionRole, number> = {
  member: 0,
  manager: 1,
  admin: 2,
  owner: 3,
};

export function personName(row: PersonRow): string {
  return row.displayName || row.player?.riotId || row.localName || 'Unknown';
}

export function personInitial(row: PersonRow): string {
  return personName(row).trim().charAt(0).toUpperCase() || '?';
}

export function memberStatus(
  row: PersonRow,
  errorMessage = '',
  successMessage = '',
): MemberStatus {
  if (errorMessage) {
    return { label: errorMessage, tone: 'danger', icon: 'alert' };
  }
  if (successMessage) {
    return { label: successMessage, tone: 'success', icon: 'success' };
  }
  if (row.player) {
    return { label: 'Riot linked', tone: 'success', icon: 'success' };
  }
  if (row.kind === 'pending') {
    return { label: 'Discord pending', tone: 'neutral', icon: 'info' };
  }
  return { label: 'Needs Riot ID', tone: 'danger', icon: 'alert' };
}

export function memberPeakRank(row: PersonRow): string {
  const rank = row.player?.peakRank ?? row.peakRank;
  return rank && rank !== 'Unranked' ? rank : '';
}

export function memberPlayerRoles(row: PersonRow): Role[] {
  const roles: Role[] = [];
  for (const role of [
    row.player?.primaryRole ?? row.primaryRole,
    row.player?.secondaryRole ?? row.secondaryRole,
  ]) {
    if (!role || role === 'N/A' || roles.includes(role)) continue;
    roles.push(role);
  }
  return roles;
}

export function toggleMemberPlayerRole(row: PersonRow, role: Role): Role[] {
  if (role === 'N/A') return memberPlayerRoles(row);
  const current = memberPlayerRoles(row);
  return current.includes(role)
    ? current.filter((selectedRole) => selectedRole !== role)
    : [...current.slice(-1), role];
}

export function canAssignMemberRole(input: {
  canManageAccessRoles: boolean;
  viewerRole: CollectionRole;
  currentRole: CollectionRole | null;
  nextRole: CollectionRole;
  requireExistingRole?: boolean;
}): boolean {
  if (!input.canManageAccessRoles) return false;
  if (input.requireExistingRole && !input.currentRole) return false;
  if (input.viewerRole === 'owner') return true;
  if (input.viewerRole !== 'admin' || input.currentRole === 'owner') {
    return false;
  }
  return (
    input.nextRole !== 'owner' && roleRank[input.nextRole] <= roleRank.admin
  );
}

export function defaultLinkForm(): LinkForm {
  return { riotId: '', platformId: DEFAULT_RIOT_PLATFORM_ID };
}

export function defaultDiscordGrantForm(row: PersonRow): DiscordGrantForm {
  return {
    username: row.pendingUsername ?? '',
    role: (row.accessRole as CollectionRole | null) ?? 'member',
  };
}
