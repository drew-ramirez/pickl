import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import {
  collectionPersonPreferenceKey,
  listCollectionPersonPreferences,
} from '$lib/server/mongo/collections/person-preferences-repository';
import {
  canManageCollectionMembers,
  canManageMatches,
  getPermissionUserForSession,
  getUserCollectionRole,
} from '$lib/server/auth/collection-authorization';
import {
  listCollectionMembers,
  listPendingCollectionMembers,
  normalizeDiscordUsername,
} from '$lib/server/mongo/collections/members-repository';
import {
  collectionPlayerAliasKey,
  serializeCollectionPlayer,
  type CollectionPlayerDocument,
  type CollectionPlayerJson,
} from '$lib/types/collection-player';
import type { CollectionRole } from '$lib/types/collection-permissions';
import type { Role } from '$lib/types/player';

type PersonRowKind = 'discord' | 'pending' | 'riot' | 'stat';

type PersonRow = {
  key: string;
  kind: PersonRowKind;
  displayName: string;
  subtitle: string | null;
  userId: string | null;
  pendingUsername: string | null;
  preferenceKey: string | null;
  accessRole: CollectionRole | null;
  player: CollectionPlayerJson | null;
  peakRank: string | null;
  primaryRole: Role;
  secondaryRole: Role;
  localName: string | null;
  games: number;
  teams: string | null;
};

type DiscordMemberOption = {
  userId: string;
  displayName: string;
  username: string | null;
};

function addNameKey(keys: Set<string>, value: string | null | undefined) {
  const key = collectionPlayerAliasKey(value);
  if (key) keys.add(key);
}

function safeArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function playerNameKeys(player: CollectionPlayerDocument): Set<string> {
  const keys = new Set<string>();
  addNameKey(keys, player.riotId);
  addNameKey(keys, player.gameName);
  for (const alias of safeArray(player.aliases)) {
    addNameKey(keys, alias.riotId);
    addNameKey(keys, alias.gameName);
  }
  for (const alias of safeArray(player.localAliases)) {
    addNameKey(keys, alias.name);
    addNameKey(keys, alias.normalizedName);
  }
  return keys;
}

function playerMatchesName(
  player: CollectionPlayerDocument,
  value: string | null | undefined,
) {
  const key = collectionPlayerAliasKey(value);
  return Boolean(key && playerNameKeys(player).has(key));
}

function serializePersonPlayer(
  player: CollectionPlayerDocument | null,
): CollectionPlayerJson | null {
  return player ? serializeCollectionPlayer(player) : null;
}

function rowPreferenceKey(value: string | null | undefined): string | null {
  const key = collectionPersonPreferenceKey(value);
  return key || null;
}

function rowPreferences(
  preferences: Map<
    string,
    Awaited<ReturnType<typeof listCollectionPersonPreferences>>[number]
  >,
  key: string | null,
  player: CollectionPlayerJson | null,
): { peakRank: string | null; primaryRole: Role; secondaryRole: Role } {
  if (player) {
    return {
      peakRank: player.peakRank ?? null,
      primaryRole: player.primaryRole ?? 'N/A',
      secondaryRole: player.secondaryRole ?? 'N/A',
    };
  }

  const preference = key ? preferences.get(key) : null;
  return {
    peakRank: preference?.peakRank ?? null,
    primaryRole: preference?.primaryRole ?? 'N/A',
    secondaryRole: preference?.secondaryRole ?? 'N/A',
  };
}

export const load: PageServerLoad = async ({ locals, params }) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const session = locals.session;
  const collectionId = params.collectionId;
  if (!session || !collectionId) {
    throw redirect(303, '/auth/discord/login');
  }

  const permissionUser = await getPermissionUserForSession(session);
  const canManagePlayerRegistry =
    permissionUser && canManageMatches(permissionUser, collectionId);
  const canManageAccessRoles =
    permissionUser && canManageCollectionMembers(permissionUser, collectionId);
  if (!permissionUser || (!canManagePlayerRegistry && !canManageAccessRoles)) {
    throw error(403, 'Forbidden');
  }

  const [members, pendingMembers, collectionPlayers, personPreferences, stats] =
    await Promise.all([
      listCollectionMembers(collectionId),
      listPendingCollectionMembers(collectionId).catch((err) => {
        console.warn(
          '[admin-members] failed to load pending Discord grants',
          err,
        );
        return [];
      }),
      listCollectionPlayers(collectionId).catch((err) => {
        console.warn('[admin-members] failed to load collection players', err);
        return [];
      }),
      listCollectionPersonPreferences(collectionId).catch((err) => {
        console.warn(
          '[admin-members] failed to load local player preferences',
          err,
        );
        return [];
      }),
      loadStats(collectionId, undefined, { sections: ['players'] }).catch(
        (err) => {
          console.warn('[admin-members] failed to load stat player rows', err);
          return null;
        },
      ),
    ]);

  const usedPuuids = new Set<string>();
  const people: PersonRow[] = [];
  const preferenceByKey = new Map(
    personPreferences.map(
      (preference) => [preference.subjectKey, preference] as const,
    ),
  );
  const memberUsernameKeys = new Set(
    members
      .map((member) => normalizeDiscordUsername(member.username))
      .filter((username): username is string => Boolean(username)),
  );
  const memberOptions: DiscordMemberOption[] = members
    .map((member) => ({
      userId: member.userId,
      displayName: member.displayName || member.username || member.userId,
      username:
        member.username && member.username !== member.displayName
          ? member.username
          : null,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  for (const member of members) {
    const linkedPlayer =
      collectionPlayers.find(
        (player) => player.discordUserId === member.userId,
      ) ?? null;
    if (linkedPlayer) usedPuuids.add(linkedPlayer.puuid);
    const player = serializePersonPlayer(linkedPlayer);
    const preferenceKey = rowPreferenceKey(
      member.displayName || member.username || member.userId,
    );

    people.push({
      key: `member:${member.userId}`,
      kind: 'discord',
      displayName: member.displayName || member.username || member.userId,
      subtitle: null,
      userId: member.userId,
      pendingUsername: null,
      preferenceKey,
      accessRole: member.role,
      player,
      ...rowPreferences(preferenceByKey, preferenceKey, player),
      localName: member.displayName || member.username || member.userId,
      games: 0,
      teams: null,
    });
  }

  for (const pendingMember of pendingMembers) {
    if (memberUsernameKeys.has(pendingMember.normalizedUsername)) continue;
    people.push({
      key: `pending:${pendingMember.normalizedUsername}`,
      kind: 'pending',
      displayName: `@${pendingMember.username}`,
      subtitle: null,
      userId: null,
      pendingUsername: pendingMember.username,
      preferenceKey: rowPreferenceKey(pendingMember.username),
      accessRole: pendingMember.role,
      player: null,
      ...rowPreferences(
        preferenceByKey,
        rowPreferenceKey(pendingMember.username),
        null,
      ),
      localName: pendingMember.username,
      games: 0,
      teams: null,
    });
  }

  for (const player of collectionPlayers) {
    if (usedPuuids.has(player.puuid)) continue;
    usedPuuids.add(player.puuid);
    const linkedPlayer = serializePersonPlayer(player);
    const localName =
      safeArray(player.localAliases)[0]?.name ?? player.gameName;
    const preferenceKey = rowPreferenceKey(localName);
    people.push({
      key: `player:${player.puuid}`,
      kind: 'riot',
      displayName: player.riotId,
      subtitle: null,
      userId: player.discordUserId ?? null,
      pendingUsername: null,
      preferenceKey,
      accessRole: null,
      player: linkedPlayer,
      ...rowPreferences(preferenceByKey, preferenceKey, linkedPlayer),
      localName,
      games: 0,
      teams: null,
    });
  }

  for (const statPlayer of stats?.playerDetails ?? []) {
    const name = statPlayer.name?.trim();
    if (!name) continue;
    if (collectionPlayers.some((player) => playerMatchesName(player, name)))
      continue;
    people.push({
      key: `stat:${collectionPlayerAliasKey(name)}`,
      kind: 'stat',
      displayName: name,
      subtitle: null,
      userId: null,
      pendingUsername: null,
      preferenceKey: rowPreferenceKey(name),
      accessRole: null,
      player: null,
      ...rowPreferences(preferenceByKey, rowPreferenceKey(name), null),
      localName: name,
      games: statPlayer.games,
      teams: statPlayer.teams || null,
    });
  }

  const representedPreferenceKeys = new Set(
    people
      .map((person) => person.preferenceKey)
      .filter((key): key is string => Boolean(key)),
  );
  for (const preference of personPreferences) {
    if (representedPreferenceKeys.has(preference.subjectKey)) continue;
    if (
      collectionPlayers.some((player) =>
        playerMatchesName(player, preference.displayName),
      )
    ) {
      continue;
    }
    people.push({
      key: `stat:${preference.subjectKey}`,
      kind: 'stat',
      displayName: preference.displayName,
      subtitle: null,
      userId: null,
      pendingUsername: null,
      preferenceKey: preference.subjectKey,
      accessRole: null,
      player: null,
      ...rowPreferences(preferenceByKey, preference.subjectKey, null),
      localName: preference.displayName,
      games: 0,
      teams: null,
    });
  }

  return {
    collectionId,
    viewerRole: getUserCollectionRole(permissionUser, collectionId),
    canManageAccessRoles,
    canManagePlayerRegistry,
    memberOptions,
    people: people.sort((a, b) => {
      if (a.kind !== b.kind) {
        const order: Record<PersonRowKind, number> = {
          discord: 0,
          pending: 1,
          riot: 2,
          stat: 3,
        };
        return order[a.kind] - order[b.kind];
      }
      return a.displayName.localeCompare(b.displayName);
    }),
  };
};
