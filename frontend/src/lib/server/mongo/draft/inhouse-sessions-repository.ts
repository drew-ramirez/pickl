import { randomBytes } from 'node:crypto';
import type { Collection, IndexDescription } from 'mongodb';
import type { InhouseSessionSeed } from '$lib/domain/inhouse-session';
import type { RiotPlatformId } from '$lib/types/collection-player';
import { getDatabase } from '../client';

export type InhouseDraftSessionState = 'preview' | 'active' | 'dismissed';

export type InhouseDraftSession = {
  publicId: string;
  state: InhouseDraftSessionState;
  collectionId: string;
  guildId: string;
  creatorDiscordUserId: string;
  sourceInteractionId?: string;
  platformId: RiotPlatformId;
  seed: InhouseSessionSeed;
  createdAt: Date;
  updatedAt: Date;
  lastAccessedAt: Date | null;
  expiresAt: Date;
};

const PREVIEW_TTL_MS = 15 * 60 * 1000;
const ACTIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const collectionName = () =>
  process.env.MONGODB_INHOUSE_DRAFT_SESSIONS_COLLECTION ||
  'inhouse_draft_sessions';

let indexesPromise: Promise<void> | null = null;

export async function ensureInhouseDraftSessionIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getDatabase()
      .then((db) =>
        db.collection<InhouseDraftSession>(collectionName()).createIndexes([
          {
            key: { publicId: 1 },
            name: 'inhouse_session_public_id',
            unique: true,
          },
          {
            key: { collectionId: 1, state: 1, updatedAt: -1 },
            name: 'inhouse_session_collection_state',
          },
          {
            key: { sourceInteractionId: 1 },
            name: 'inhouse_session_source_interaction',
            unique: true,
            partialFilterExpression: {
              sourceInteractionId: { $type: 'string' },
            },
          },
          {
            key: { expiresAt: 1 },
            name: 'inhouse_session_expiry',
            expireAfterSeconds: 0,
          },
        ] satisfies IndexDescription[]),
      )
      .then(() => undefined)
      .catch((error) => {
        indexesPromise = null;
        throw error;
      });
  }
  return indexesPromise;
}

async function sessions(): Promise<Collection<InhouseDraftSession>> {
  const db = await getDatabase();
  void ensureInhouseDraftSessionIndexes().catch((error) =>
    console.warn('[inhouse-sessions] Failed to ensure indexes', error),
  );
  return db.collection<InhouseDraftSession>(collectionName());
}

export function createInhousePublicId(): string {
  return randomBytes(6).toString('base64url');
}

export async function createInhouseDraftPreview(input: {
  collectionId: string;
  guildId: string;
  creatorDiscordUserId: string;
  sourceInteractionId: string;
  platformId: RiotPlatformId;
  seed: InhouseSessionSeed;
}): Promise<InhouseDraftSession> {
  const collection = await sessions();
  const sourceInteractionId = input.sourceInteractionId.trim();
  const existing = await collection.findOne({ sourceInteractionId });
  if (existing) return existing;
  const now = new Date();
  const document: InhouseDraftSession = {
    publicId: createInhousePublicId(),
    state: 'preview',
    collectionId: input.collectionId.trim(),
    guildId: input.guildId.trim(),
    creatorDiscordUserId: input.creatorDiscordUserId.trim(),
    sourceInteractionId,
    platformId: input.platformId,
    seed: structuredClone(input.seed),
    createdAt: now,
    updatedAt: now,
    lastAccessedAt: null,
    expiresAt: new Date(now.getTime() + PREVIEW_TTL_MS),
  };
  try {
    await collection.insertOne(document);
    return document;
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      const retried = await collection.findOne({ sourceInteractionId });
      if (retried) return retried;
    }
    throw error;
  }
}

export async function getInhouseDraftSession(
  publicId: string,
): Promise<InhouseDraftSession | null> {
  const id = publicId.trim();
  if (!id) return null;
  return (await sessions()).findOne({
    publicId: id,
    expiresAt: { $gt: new Date() },
  });
}

export async function getInhouseDraftSessionBySourceInteractionId(
  sourceInteractionId: string,
): Promise<InhouseDraftSession | null> {
  const id = sourceInteractionId.trim();
  if (!id) return null;
  return (await sessions()).findOne({
    sourceInteractionId: id,
    expiresAt: { $gt: new Date() },
  });
}

export async function activateInhouseDraftSession(input: {
  publicId: string;
  guildId: string;
}): Promise<{ session: InhouseDraftSession; alreadyActive: boolean } | null> {
  const now = new Date();
  const collection = await sessions();
  const activated = await collection.findOneAndUpdate(
    {
      publicId: input.publicId,
      guildId: input.guildId,
      state: 'preview',
      expiresAt: { $gt: now },
    },
    {
      $set: {
        state: 'active',
        updatedAt: now,
        expiresAt: new Date(now.getTime() + ACTIVE_TTL_MS),
      },
    },
    { returnDocument: 'after' },
  );
  if (activated) return { session: activated, alreadyActive: false };
  const existing = await collection.findOne({
    publicId: input.publicId,
    guildId: input.guildId,
    state: 'active',
    expiresAt: { $gt: now },
  });
  return existing ? { session: existing, alreadyActive: true } : null;
}

export async function touchInhouseDraftSession(
  publicId: string,
): Promise<InhouseDraftSession | null> {
  const now = new Date();
  return (await sessions()).findOneAndUpdate(
    { publicId, state: 'active', expiresAt: { $gt: now } },
    {
      $set: {
        lastAccessedAt: now,
        updatedAt: now,
        expiresAt: new Date(now.getTime() + ACTIVE_TTL_MS),
      },
    },
    { returnDocument: 'after' },
  );
}

export async function dismissInhouseDraftPreview(
  publicId: string,
  guildId: string,
): Promise<InhouseDraftSession | null> {
  const collection = await sessions();
  const dismissed = await collection.findOneAndUpdate(
    { publicId, guildId, state: 'preview' },
    { $set: { state: 'dismissed', updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (dismissed) return dismissed;
  return collection.findOne({ publicId, guildId, state: 'dismissed' });
}
