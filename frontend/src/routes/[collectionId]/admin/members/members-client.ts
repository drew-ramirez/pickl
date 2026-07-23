import type { CollectionPlayerJson } from '$lib/types/collection-player';
import type { RiotPlatformId } from '$lib/types/collection-player';
import type { Role } from '$lib/types/player';
import type { CollectionRole, PreferencePatch } from './member-helpers';

export type MembersClientResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

type LocalPreference = {
  peakRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
};

async function requestJson<T>(
  url: string,
  init: RequestInit,
  fallbackError: string,
  fetcher: typeof fetch,
): Promise<MembersClientResult<T>> {
  try {
    const response = await fetcher(url, init);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error =
        body &&
        typeof body === 'object' &&
        'error' in body &&
        typeof body.error === 'string'
          ? body.error
          : fallbackError;
      return { ok: false, error };
    }
    if (!body || typeof body !== 'object' || !('data' in body)) {
      return { ok: false, error: fallbackError };
    }
    return { ok: true, data: body.data as T };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : fallbackError,
    };
  }
}

const collectionBase = (collectionId: string) =>
  `/api/collections/${encodeURIComponent(collectionId)}`;

export function updateMemberRole(
  collectionId: string,
  userId: string,
  role: CollectionRole,
  fetcher: typeof fetch = fetch,
) {
  return requestJson<{ userId: string; role: CollectionRole }>(
    `${collectionBase(collectionId)}/members/${encodeURIComponent(userId)}/role`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    },
    'Failed to update access role.',
    fetcher,
  );
}

export function grantPendingMember(
  collectionId: string,
  input: { username: string; role: CollectionRole },
  fetcher: typeof fetch = fetch,
) {
  return requestJson<{ status: 'applied' | 'pending' }>(
    `${collectionBase(collectionId)}/members/pending`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
    'Failed to save Discord access.',
    fetcher,
  );
}

export function updatePlayerPreferences(
  collectionId: string,
  puuid: string,
  patch: PreferencePatch,
  fetcher: typeof fetch = fetch,
) {
  return requestJson<{ player: CollectionPlayerJson }>(
    `${collectionBase(collectionId)}/players/${encodeURIComponent(puuid)}/preferences`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
    'Failed to update player preferences.',
    fetcher,
  );
}

export function updateLocalMemberPreferences(
  collectionId: string,
  input: PreferencePatch & { subjectKey: string; displayName: string },
  fetcher: typeof fetch = fetch,
) {
  return requestJson<{ preference: LocalPreference }>(
    `${collectionBase(collectionId)}/members/preferences`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
    'Failed to update player preferences.',
    fetcher,
  );
}

export function linkMemberPlayer(
  collectionId: string,
  input: {
    riotId: string;
    platformId: RiotPlatformId;
    localName: string;
    discordUserId: string | null;
    peakRank: string | null;
    primaryRole: Role;
    secondaryRole: Role;
  },
  fetcher: typeof fetch = fetch,
) {
  return requestJson<{
    status: 'imported' | 'updated';
    player: CollectionPlayerJson;
  }>(
    `${collectionBase(collectionId)}/players/link`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
    'Failed to link Riot ID.',
    fetcher,
  );
}
