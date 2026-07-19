import { env } from '$env/dynamic/private';
import type { Collection, IndexDescription } from 'mongodb';
import type { RiotPlatformId } from '$lib/types/collection-player';
import { getDatabase } from '../client';

export type DiscordGuildBinding = {
  guildId: string;
  collectionId: string;
  defaultPlatformId: RiotPlatformId;
  configuredBy: string;
  configuredByName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const bindingCollectionName = () =>
  env.MONGODB_DISCORD_GUILD_BINDINGS_COLLECTION || 'discord_guild_bindings';

let indexesPromise: Promise<void> | null = null;

export async function ensureDiscordIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getDatabase()
      .then(async (db) => {
        await db
          .collection<DiscordGuildBinding>(bindingCollectionName())
          .createIndexes([
            {
              key: { guildId: 1 },
              name: 'discord_binding_guild',
              unique: true,
            },
            {
              key: { collectionId: 1 },
              name: 'discord_binding_collection',
            },
          ] satisfies IndexDescription[]);
      })
      .catch((error) => {
        indexesPromise = null;
        throw error;
      });
  }
  return indexesPromise;
}

async function bindings(): Promise<Collection<DiscordGuildBinding>> {
  const db = await getDatabase();
  void ensureDiscordIndexes().catch((error) =>
    console.warn('[discord] Failed to ensure indexes', error),
  );
  return db.collection<DiscordGuildBinding>(bindingCollectionName());
}

export async function getDiscordGuildBinding(
  guildId: string,
): Promise<DiscordGuildBinding | null> {
  if (!guildId.trim()) return null;
  return bindings().then((collection) => collection.findOne({ guildId }));
}

export async function upsertDiscordGuildBinding(input: {
  guildId: string;
  collectionId: string;
  defaultPlatformId: RiotPlatformId;
  configuredBy: string;
  configuredByName?: string | null;
}): Promise<DiscordGuildBinding> {
  const collection = await bindings();
  const now = new Date();
  const guildId = input.guildId.trim();
  const collectionId = input.collectionId.trim();
  await collection.updateOne(
    { guildId },
    {
      $set: {
        collectionId,
        defaultPlatformId: input.defaultPlatformId,
        configuredBy: input.configuredBy,
        configuredByName: input.configuredByName ?? null,
        updatedAt: now,
      },
      $setOnInsert: { guildId, createdAt: now },
    },
    { upsert: true },
  );
  const result = await collection.findOne({ guildId });
  if (!result) throw new Error('Discord guild binding was not saved.');
  return result;
}
