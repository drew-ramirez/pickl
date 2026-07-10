import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import { normalizeCollectionPermissions } from '$lib/permissions/collection-permissions';
import type { CollectionPermissionMap } from '$lib/types/collection-permissions';
import type { UserPickems } from '$lib/types/pickems';

export interface UserDocument extends Document {
  userId: string;
  username: string;
  discriminator?: string | null;
  globalName?: string | null;
  avatar?: string | null;
  email?: string | null;
  collections?: string[];
  collectionPermissions?: CollectionPermissionMap;
  pickems?: UserPickems;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UpsertDiscordUserPayload {
  userId: string;
  username: string;
  discriminator?: string | null;
  globalName?: string | null;
  avatar?: string | null;
  email?: string | null;
  collections?: string[];
  collectionPermissions?: CollectionPermissionMap;
  pickems?: UserPickems;
}

function getCollectionName(): string {
  return process.env.MONGODB_USERS_COLLECTION || 'users';
}

const USER_INDEXES: IndexDescription[] = [
  { key: { userId: 1 }, name: 'users_user_id', unique: true },
  { key: { collections: 1 }, name: 'users_collections' },
  {
    key: { 'collectionPermissions.$**': 1 },
    name: 'users_collection_permissions',
  },
];

let userIndexesPromise: Promise<void> | null = null;

export async function ensureUserIndexes(): Promise<void> {
  if (!userIndexesPromise) {
    userIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<UserDocument>(getCollectionName())
          .createIndexes(USER_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        userIndexesPromise = null;
        throw error;
      });
  }
  return userIndexesPromise;
}

function scheduleUserIndexes(): void {
  void ensureUserIndexes().catch((error) => {
    console.warn('[users-repository] Failed to ensure MongoDB indexes', error);
  });
}

export async function getUsersCollection(): Promise<Collection<UserDocument>> {
  const db = await getDatabase();
  scheduleUserIndexes();
  return db.collection<UserDocument>(getCollectionName());
}

export function normalizeCollections(
  collections: string[] | undefined,
): string[] {
  if (!Array.isArray(collections)) return [];
  return Array.from(
    new Set(
      collections
        .filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
        )
        .map((value) => value.trim()),
    ),
  );
}

export async function listAdminsForCollections(collectionIds: string[]) {
  if (!collectionIds.length) return [];
  const collection = await getUsersCollection();
  const normalized = collectionIds.map((value) => value.trim()).filter(Boolean);
  const permissionQueries = normalized.flatMap((id) => [
    { [`collectionPermissions.${id}.role`]: { $in: ['owner', 'admin'] } },
    { [`collectionPermissions.${id}.isAdmin`]: true },
  ]);
  const cursor = collection.find(
    { $or: permissionQueries },
    { projection: { userId: 1, username: 1 } },
  );
  const admins = await cursor.toArray();
  return admins.map((user) => ({
    userId: user.userId,
    username: user.username,
  }));
}

export async function getUserById(
  userId: string,
): Promise<UserDocument | null> {
  const collection = await getUsersCollection();
  const document = await collection.findOne({ userId });
  return document ?? null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const normalizedDiscordUsername = (value: string) =>
  value
    .replace(/#\d{4}$/u, '')
    .trim()
    .replace(/^@+/u, '')
    .trim()
    .toLowerCase();

export async function getUserByDiscordUsername(
  username: string,
): Promise<UserDocument | null> {
  const normalizedUsername = normalizedDiscordUsername(username);
  if (!normalizedUsername) return null;
  const collection = await getUsersCollection();
  const document = await collection.findOne({
    username: {
      $regex: `^${escapeRegExp(normalizedUsername)}$`,
      $options: 'i',
    },
  });
  return document ?? null;
}

export async function getPermissionUserForSession(
  session: { userId: string } | null | undefined,
): Promise<UserDocument | null> {
  if (!session?.userId) return null;
  return getUserById(session.userId);
}

export async function upsertDiscordUser(
  payload: UpsertDiscordUserPayload,
): Promise<UserDocument> {
  const collection = await getUsersCollection();
  const now = new Date();
  const collections = normalizeCollections(payload.collections);
  const collectionPermissions =
    payload.collectionPermissions === undefined
      ? undefined
      : normalizeCollectionPermissions(payload.collectionPermissions);
  const update: Record<string, unknown> = {
    $set: {
      username: payload.username,
      discriminator: payload.discriminator ?? null,
      globalName: payload.globalName ?? null,
      avatar: payload.avatar ?? null,
      email: payload.email ?? null,
      collections,
      updatedAt: now,
    },
    $setOnInsert: { userId: payload.userId, createdAt: now },
  };
  if (collectionPermissions !== undefined) {
    (update.$set as Record<string, unknown>).collectionPermissions =
      collectionPermissions;
  }

  const result = await collection.findOneAndUpdate(
    { userId: payload.userId },
    update,
    { upsert: true, returnDocument: 'after' },
  );
  if (result?.value) return result.value as WithId<UserDocument>;

  return {
    userId: payload.userId,
    username: payload.username,
    discriminator: payload.discriminator ?? null,
    globalName: payload.globalName ?? null,
    avatar: payload.avatar ?? null,
    email: payload.email ?? null,
    collections,
    collectionPermissions:
      collectionPermissions === undefined ? undefined : collectionPermissions,
    createdAt: now,
    updatedAt: now,
  };
}
