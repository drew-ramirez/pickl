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

export type CollectionPlayerIdentityResolver = {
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
  const existing = map.get(key);
  if (!existing) {
    map.set(key, player);
    return;
  }
  if (existing.puuid !== player.puuid) {
    map.set(key, null);
  }
}

function addExact(
  map: Map<string, CollectionPlayerDocument>,
  key: string,
  player: CollectionPlayerDocument,
) {
  if (key) map.set(key, player);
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
  const exactAliases = new Map<string, CollectionPlayerDocument>();
  const uniqueNames = new Map<string, CollectionPlayerDocument | null>();

  for (const player of players) {
    if (!player?.puuid) continue;

    addExact(exactAliases, collectionPlayerAliasKey(player.riotId), player);
    addUnique(uniqueNames, collectionPlayerAliasKey(player.gameName), player);

    for (const alias of player.aliases ?? []) {
      addExact(exactAliases, collectionPlayerAliasKey(alias.riotId), player);
      addUnique(uniqueNames, collectionPlayerAliasKey(alias.gameName), player);
    }

    for (const alias of player.localAliases ?? []) {
      addExact(
        exactAliases,
        alias.normalizedName || collectionPlayerAliasKey(alias.name),
        player,
      );
    }
  }

  function findPlayer(
    name: string | null | undefined,
  ): CollectionPlayerDocument | null {
    const key = collectionPlayerAliasKey(name);
    if (!key) return null;
    const exact = exactAliases.get(key);
    if (exact) return exact;
    return uniqueNames.get(key) ?? null;
  }

  return {
    resolve: (name) => {
      const player = findPlayer(name);
      return player ? resolved(player) : null;
    },
    matchesPlayer: (name) => Boolean(findPlayer(name)),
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
