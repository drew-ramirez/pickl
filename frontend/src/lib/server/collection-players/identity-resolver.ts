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
  | { status: 'ambiguous' }
  | { status: 'missing' };

export type CollectionPlayerIdentityResolver = {
  lookup: (name: string | null | undefined) => CollectionPlayerIdentityLookup;
  resolve: (name: string | null | undefined) => ResolvedPlayerIdentity | null;
  matchesPlayer: (name: string | null | undefined) => boolean;
  players: CollectionPlayerDocument[];
};

function addUnique(
  map: Map<string, CollectionPlayerDocument | null>,
  key: string,
  player: CollectionPlayerDocument,
) {
  if (!key) return;
  if (!map.has(key)) {
    map.set(key, player);
    return;
  }
  const existing = map.get(key);
  if (!existing || existing.puuid !== player.puuid) {
    map.set(key, null);
  }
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
  const exactAliases = new Map<string, CollectionPlayerDocument | null>();
  const uniqueNames = new Map<string, CollectionPlayerDocument | null>();

  for (const player of players) {
    if (!player?.puuid) continue;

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
    if (exactAliases.has(key)) {
      const exact = exactAliases.get(key);
      return exact
        ? { status: 'resolved', identity: resolved(exact) }
        : { status: 'ambiguous' };
    }
    if (uniqueNames.has(key)) {
      const unique = uniqueNames.get(key);
      return unique
        ? { status: 'resolved', identity: resolved(unique) }
        : { status: 'ambiguous' };
    }
    return { status: 'missing' };
  }

  return {
    lookup,
    resolve: (name) => {
      const result = lookup(name);
      return result.status === 'resolved' ? result.identity : null;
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
