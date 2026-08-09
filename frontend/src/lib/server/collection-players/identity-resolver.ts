import {
  collectionPlayerAliasKey,
  type CollectionPlayerDocument,
} from '$lib/types/collection-player';

export type ResolvedPlayerIdentity = {
  key: string;
  displayName: string;
  puuid: string;
  player: CollectionPlayerDocument;
};

export type CollectionPlayerIdentityLookup =
  | { status: 'resolved'; identity: ResolvedPlayerIdentity }
  | { status: 'ambiguous'; candidates: ResolvedPlayerIdentity[] }
  | { status: 'missing' };

export type CollectionPlayerIdentityResolver = {
  lookup: (name: string | null | undefined) => CollectionPlayerIdentityLookup;
  resolve: (name: string | null | undefined) => ResolvedPlayerIdentity | null;
  lookupPuuid: (
    puuid: string | null | undefined,
  ) => ResolvedPlayerIdentity | null;
  matchesPlayer: (name: string | null | undefined) => boolean;
  players: CollectionPlayerDocument[];
};

function addUnique(
  map: Map<string, Map<string, CollectionPlayerDocument>>,
  key: string,
  player: CollectionPlayerDocument,
) {
  if (!key) return;
  const identities =
    map.get(key) ?? new Map<string, CollectionPlayerDocument>();
  identities.set(player.puuid, player);
  map.set(key, identities);
}

function canonicalDisplayName(player: CollectionPlayerDocument): string {
  return player.riotId?.trim() || player.gameName?.trim() || player.puuid;
}

function resolved(player: CollectionPlayerDocument): ResolvedPlayerIdentity {
  return {
    key: player.puuid,
    displayName: canonicalDisplayName(player),
    puuid: player.puuid,
    player,
  };
}

export function createCollectionPlayerIdentityResolver(
  players: CollectionPlayerDocument[] = [],
): CollectionPlayerIdentityResolver {
  const exactAliases = new Map<string, Map<string, CollectionPlayerDocument>>();
  const uniqueNames = new Map<string, Map<string, CollectionPlayerDocument>>();
  const byPuuid = new Map<string, CollectionPlayerDocument>();

  for (const player of players) {
    if (!player?.puuid) continue;
    byPuuid.set(player.puuid, player);

    addUnique(exactAliases, collectionPlayerAliasKey(player.riotId), player);
    addUnique(uniqueNames, collectionPlayerAliasKey(player.gameName), player);

    for (const alias of player.aliases ?? []) {
      addUnique(exactAliases, collectionPlayerAliasKey(alias.riotId), player);
      addUnique(uniqueNames, collectionPlayerAliasKey(alias.gameName), player);
    }

    for (const alias of player.localAliases ?? []) {
      addUnique(
        exactAliases,
        alias.normalizedName || collectionPlayerAliasKey(alias.name),
        player,
      );
    }
  }

  function lookup(
    name: string | null | undefined,
  ): CollectionPlayerIdentityLookup {
    const key = collectionPlayerAliasKey(name);
    if (!key) return { status: 'missing' };
    const matches = exactAliases.get(key) ?? uniqueNames.get(key);
    if (matches) {
      const candidates = [...matches.values()]
        .map(resolved)
        .sort(
          (left, right) =>
            left.puuid.localeCompare(right.puuid) ||
            left.displayName.localeCompare(right.displayName),
        );
      return candidates.length === 1
        ? { status: 'resolved', identity: candidates[0] }
        : { status: 'ambiguous', candidates };
    }
    return { status: 'missing' };
  }

  return {
    lookup,
    resolve: (name) => {
      const result = lookup(name);
      return result.status === 'resolved' ? result.identity : null;
    },
    lookupPuuid: (puuid) => {
      const key = puuid?.trim();
      const player = key ? byPuuid.get(key) : null;
      return player ? resolved(player) : null;
    },
    matchesPlayer: (name) => lookup(name).status === 'resolved',
    players,
  };
}

export async function loadCollectionPlayerIdentityResolver(
  collectionId: string | null | undefined,
): Promise<CollectionPlayerIdentityResolver> {
  const trimmedId = collectionId?.trim();
  if (!trimmedId) return createCollectionPlayerIdentityResolver();
  try {
    const { hasMongoConfiguration } = await import('$lib/server/mongo/client');
    if (!hasMongoConfiguration())
      return createCollectionPlayerIdentityResolver();

    const { listCollectionPlayers } = await import(
      '$lib/server/mongo/collections/players-repository'
    );
    return createCollectionPlayerIdentityResolver(
      await listCollectionPlayers(trimmedId),
    );
  } catch (error) {
    console.warn(
      '[collection-player-identity] failed to load collection players',
      error,
    );
    return createCollectionPlayerIdentityResolver();
  }
}
