import { env } from '$env/dynamic/private';
import type { Collection, IndexDescription, WithId } from 'mongodb';
import { bumpCacheDomainVersionLater } from '$lib/server/cache';
import type {
  CollectionPlayerAlias,
  CollectionPlayerDocument,
  CollectionPlayerImportSource,
  CollectionPlayerLocalAlias,
  RiotAccountRegion,
  RiotPlatformId,
} from '$lib/types/collection-player';
import {
  collectionPlayerAliasKey,
  normalizeCollectionPlayerAliasName,
  normalizeCollectionPlayerPeakRank,
  normalizeCollectionPlayerRank,
  normalizeCollectionPlayerRole,
} from '$lib/types/collection-player';
import type { Role } from '$lib/types/player';
import { getDatabase } from '../client';

export type UpsertCollectionPlayerInput = {
  collectionId: string;
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: RiotPlatformId;
  accountRegion: RiotAccountRegion;
  profileIconId?: number | null;
  importSource?: CollectionPlayerImportSource | null;
  aliasSource?: string | null;
  localAliasName?: string | null;
  discordUserId?: string | null;
  peakRank?: string | null;
  lastRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
};

export type UpsertCollectionPlayerResult = {
  status: 'imported' | 'updated';
  player: CollectionPlayerDocument;
};

export type UpdateCollectionPlayerPreferencesInput = {
  collectionId: string;
  puuid: string;
  discordUserId?: string | null;
  peakRank?: string | null;
  lastRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
  localAliasName?: string | null;
  aliasSource?: string | null;
};

function getCollectionName(): string {
  return env.MONGODB_COLLECTION_PLAYERS_COLLECTION || 'collection_players';
}

const COLLECTION_PLAYER_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, puuid: 1 },
    name: 'collection_players_collection_puuid',
    unique: true,
  },
  {
    key: { collectionId: 1, riotId: 1 },
    name: 'collection_players_collection_riot_id',
  },
  {
    key: { collectionId: 1, gameName: 1, tagLine: 1 },
    name: 'collection_players_collection_riot_name',
  },
  {
    key: { collectionId: 1, updatedAt: -1 },
    name: 'collection_players_collection_updated',
  },
  {
    key: { collectionId: 1, 'localAliases.normalizedName': 1 },
    name: 'collection_players_collection_local_alias',
  },
  {
    key: { collectionId: 1, discordUserId: 1 },
    name: 'collection_players_collection_discord_user',
  },
];

let collectionPlayerIndexesPromise: Promise<void> | null = null;

export async function ensureCollectionPlayerIndexes(): Promise<void> {
  if (!collectionPlayerIndexesPromise) {
    collectionPlayerIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<CollectionPlayerDocument>(getCollectionName())
          .createIndexes(COLLECTION_PLAYER_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        collectionPlayerIndexesPromise = null;
        throw error;
      });
  }

  return collectionPlayerIndexesPromise;
}

function scheduleCollectionPlayerIndexes(): void {
  void ensureCollectionPlayerIndexes().catch((error) => {
    console.warn(
      '[collection-players-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getCollectionPlayersCollection(): Promise<
  Collection<CollectionPlayerDocument>
> {
  const db = await getDatabase();
  scheduleCollectionPlayerIndexes();
  return db.collection<CollectionPlayerDocument>(getCollectionName());
}

function normalizeCollectionId(collectionId: string): string {
  return collectionId.trim();
}

function aliasKey(
  alias: Pick<CollectionPlayerAlias, 'riotId' | 'platformId'>,
): string {
  return `${alias.riotId.trim().toLowerCase()}|${alias.platformId ?? ''}`;
}

function makeAlias(
  player: Pick<
    CollectionPlayerDocument,
    'riotId' | 'gameName' | 'tagLine' | 'platformId'
  >,
  now: Date,
  source?: string | null,
): CollectionPlayerAlias {
  return {
    riotId: player.riotId,
    gameName: player.gameName,
    tagLine: player.tagLine,
    platformId: player.platformId,
    addedAt: now,
    source: source ?? null,
  };
}

function mergeAliases(
  existing: CollectionPlayerDocument | null,
  next: Pick<
    CollectionPlayerDocument,
    'riotId' | 'gameName' | 'tagLine' | 'platformId'
  >,
  now: Date,
  source?: string | null,
): CollectionPlayerAlias[] {
  const aliases = new Map<string, CollectionPlayerAlias>();

  for (const alias of existing?.aliases ?? []) {
    if (!alias?.riotId) continue;
    aliases.set(aliasKey(alias), {
      ...alias,
      addedAt:
        alias.addedAt instanceof Date ? alias.addedAt : new Date(alias.addedAt),
    });
  }

  if (existing?.riotId && aliasKey(existing) !== aliasKey(next)) {
    const alias = makeAlias(existing, now, source);
    aliases.set(aliasKey(alias), alias);
  }

  return [...aliases.values()].sort(
    (a, b) => b.addedAt.getTime() - a.addedAt.getTime(),
  );
}

function localAliasKey(
  alias: Pick<CollectionPlayerLocalAlias, 'normalizedName' | 'name'>,
): string {
  return alias.normalizedName || collectionPlayerAliasKey(alias.name);
}

function mergeLocalAliases(
  existing: CollectionPlayerDocument | null,
  localAliasName: string | null | undefined,
  now: Date,
  source?: string | null,
): CollectionPlayerLocalAlias[] {
  const aliases = new Map<string, CollectionPlayerLocalAlias>();

  for (const alias of existing?.localAliases ?? []) {
    const name = normalizeCollectionPlayerAliasName(alias?.name);
    if (!name) continue;
    const normalizedName =
      alias.normalizedName || collectionPlayerAliasKey(name);
    aliases.set(normalizedName, {
      name,
      normalizedName,
      addedAt:
        alias.addedAt instanceof Date ? alias.addedAt : new Date(alias.addedAt),
      source: alias.source ?? null,
    });
  }

  const nextName = normalizeCollectionPlayerAliasName(localAliasName);
  if (nextName) {
    const alias: CollectionPlayerLocalAlias = {
      name: nextName,
      normalizedName: collectionPlayerAliasKey(nextName),
      addedAt: now,
      source: source ?? null,
    };
    aliases.set(localAliasKey(alias), alias);
  }

  return [...aliases.values()].sort(
    (a, b) => b.addedAt.getTime() - a.addedAt.getTime(),
  );
}

function normalizeOptionalDiscordUserId(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function buildPreferenceSet(
  input: Partial<
    Pick<
      CollectionPlayerDocument,
      | 'discordUserId'
      | 'peakRank'
      | 'lastRank'
      | 'primaryRole'
      | 'secondaryRole'
    >
  >,
): Partial<
  Pick<
    CollectionPlayerDocument,
    'discordUserId' | 'peakRank' | 'lastRank' | 'primaryRole' | 'secondaryRole'
  >
> {
  const set: Partial<
    Pick<
      CollectionPlayerDocument,
      | 'discordUserId'
      | 'peakRank'
      | 'lastRank'
      | 'primaryRole'
      | 'secondaryRole'
    >
  > = {};

  const discordUserId = normalizeOptionalDiscordUserId(input.discordUserId);
  if (discordUserId !== undefined) set.discordUserId = discordUserId;

  if (input.peakRank !== undefined) {
    set.peakRank = normalizeCollectionPlayerPeakRank(input.peakRank);
  }
  if (input.lastRank !== undefined) {
    set.lastRank = normalizeCollectionPlayerRank(input.lastRank);
  }
  if (input.primaryRole !== undefined) {
    set.primaryRole = normalizeCollectionPlayerRole(input.primaryRole) ?? 'N/A';
  }
  if (input.secondaryRole !== undefined) {
    set.secondaryRole =
      normalizeCollectionPlayerRole(input.secondaryRole) ?? 'N/A';
  }

  return set;
}

export async function listCollectionPlayers(
  collectionId: string,
): Promise<CollectionPlayerDocument[]> {
  const trimmedId = normalizeCollectionId(collectionId);
  if (!trimmedId) return [];

  const collection = await getCollectionPlayersCollection();
  const documents = await collection
    .find({ collectionId: trimmedId })
    .sort({ gameName: 1, tagLine: 1, updatedAt: -1 })
    .toArray();

  return documents.map(
    ({ _id, ...document }) => document as CollectionPlayerDocument,
  );
}

export async function getCollectionPlayer(
  collectionId: string,
  puuid: string,
): Promise<WithId<CollectionPlayerDocument> | null> {
  const trimmedId = normalizeCollectionId(collectionId);
  const trimmedPuuid = puuid.trim();
  if (!trimmedId || !trimmedPuuid) return null;

  const collection = await getCollectionPlayersCollection();
  return collection.findOne({ collectionId: trimmedId, puuid: trimmedPuuid });
}

export async function upsertCollectionPlayer(
  input: UpsertCollectionPlayerInput,
): Promise<UpsertCollectionPlayerResult> {
  const collectionId = normalizeCollectionId(input.collectionId);
  const puuid = input.puuid.trim();
  if (!collectionId || !puuid) {
    throw new Error(
      '[collection-players] collectionId and puuid are required.',
    );
  }

  const collection = await getCollectionPlayersCollection();
  const existing = await collection.findOne({ collectionId, puuid });
  const now = new Date();
  const nextProfile: Pick<
    CollectionPlayerDocument,
    'riotId' | 'gameName' | 'tagLine' | 'platformId'
  > = {
    riotId: input.riotId.trim(),
    gameName: input.gameName.trim(),
    tagLine: input.tagLine.trim(),
    platformId: input.platformId,
  };
  const aliases = mergeAliases(
    existing,
    nextProfile,
    now,
    input.aliasSource ?? input.importSource?.type,
  );
  const localAliases = mergeLocalAliases(
    existing,
    input.localAliasName,
    now,
    input.aliasSource ?? input.importSource?.type,
  );
  const profileIconId =
    typeof input.profileIconId === 'number' &&
    Number.isFinite(input.profileIconId)
      ? input.profileIconId
      : (existing?.profileIconId ?? null);
  const preferenceSet = buildPreferenceSet(input);
  const peakRank =
    preferenceSet.peakRank !== undefined
      ? preferenceSet.peakRank
      : normalizeCollectionPlayerPeakRank(existing?.peakRank);
  const lastRank =
    preferenceSet.lastRank !== undefined
      ? preferenceSet.lastRank
      : (normalizeCollectionPlayerRank(existing?.lastRank) ?? null);

  const update = {
    $set: {
      collectionId,
      puuid,
      riotId: nextProfile.riotId,
      gameName: nextProfile.gameName,
      tagLine: nextProfile.tagLine,
      platformId: input.platformId,
      accountRegion: input.accountRegion,
      profileIconId,
      aliases,
      localAliases,
      discordUserId:
        preferenceSet.discordUserId !== undefined
          ? preferenceSet.discordUserId
          : (existing?.discordUserId ?? null),
      peakRank,
      lastRank,
      primaryRole: preferenceSet.primaryRole ?? existing?.primaryRole ?? 'N/A',
      secondaryRole:
        preferenceSet.secondaryRole ?? existing?.secondaryRole ?? 'N/A',
      importSource: input.importSource ?? existing?.importSource ?? null,
      updatedAt: now,
      lastImportedAt: now,
      lastSyncedAt: now,
    },
    $setOnInsert: {
      createdAt: now,
    },
  };

  await collection.updateOne({ collectionId, puuid }, update, { upsert: true });

  bumpCacheDomainVersionLater('collection', [collectionId.toLowerCase()]);

  return {
    status: existing ? 'updated' : 'imported',
    player: {
      ...(existing ?? {}),
      collectionId,
      puuid,
      riotId: nextProfile.riotId,
      gameName: nextProfile.gameName,
      tagLine: nextProfile.tagLine,
      platformId: input.platformId,
      accountRegion: input.accountRegion,
      profileIconId,
      aliases,
      localAliases,
      discordUserId:
        preferenceSet.discordUserId !== undefined
          ? preferenceSet.discordUserId
          : (existing?.discordUserId ?? null),
      peakRank,
      lastRank,
      primaryRole: preferenceSet.primaryRole ?? existing?.primaryRole ?? 'N/A',
      secondaryRole:
        preferenceSet.secondaryRole ?? existing?.secondaryRole ?? 'N/A',
      importSource: input.importSource ?? existing?.importSource ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastImportedAt: now,
      lastSyncedAt: now,
    },
  };
}

export async function updateCollectionPlayerPreferences(
  input: UpdateCollectionPlayerPreferencesInput,
): Promise<CollectionPlayerDocument | null> {
  const collectionId = normalizeCollectionId(input.collectionId);
  const puuid = input.puuid.trim();
  if (!collectionId || !puuid) return null;

  const collection = await getCollectionPlayersCollection();
  const existing = await collection.findOne({ collectionId, puuid });
  if (!existing) return null;

  const now = new Date();
  const preferenceSet = buildPreferenceSet(input);
  const localAliases = mergeLocalAliases(
    existing,
    input.localAliasName,
    now,
    input.aliasSource,
  );

  const updateSet: Partial<CollectionPlayerDocument> = {
    ...preferenceSet,
    localAliases,
    updatedAt: now,
  };

  await collection.updateOne({ collectionId, puuid }, { $set: updateSet });

  bumpCacheDomainVersionLater('collection', [collectionId.toLowerCase()]);

  const { _id, ...document } = existing;
  return {
    ...(document as CollectionPlayerDocument),
    ...updateSet,
  };
}

export async function deleteCollectionPlayer(
  collectionId: string,
  puuid: string,
): Promise<boolean> {
  const trimmedId = normalizeCollectionId(collectionId);
  const trimmedPuuid = puuid.trim();
  if (!trimmedId || !trimmedPuuid) return false;

  const collection = await getCollectionPlayersCollection();
  const result = await collection.deleteOne({
    collectionId: trimmedId,
    puuid: trimmedPuuid,
  });
  if (result.deletedCount) {
    bumpCacheDomainVersionLater('collection', [trimmedId.toLowerCase()]);
  }
  return Boolean(result.deletedCount);
}
