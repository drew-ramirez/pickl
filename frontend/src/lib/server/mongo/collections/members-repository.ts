import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import {
  collectionRoleRank,
  getUserCollectionRole,
  normalizeCollectionPermissions,
  permissionForRole,
} from '$lib/permissions/collection-permissions';
import type {
  CollectionPermission,
  CollectionRole,
} from '$lib/types/collection-permissions';
import {
  getUserById,
  getUsersCollection,
  normalizeCollections,
  type UserDocument,
} from '../users/identity-repository';

export interface PendingCollectionMemberDocument extends Document {
  collectionId: string;
  username: string;
  normalizedUsername: string;
  role: CollectionRole;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CollectionMemberSummary {
  userId: string;
  username: string;
  displayName: string;
  discriminator?: string | null;
  avatar?: string | null;
  email?: string | null;
  role: CollectionRole;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PendingCollectionMemberSummary {
  collectionId: string;
  username: string;
  normalizedUsername: string;
  role: CollectionRole;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

function getPendingCollectionMembersName(): string {
  return (
    process.env.MONGODB_PENDING_COLLECTION_MEMBERS_COLLECTION ||
    'pending_collection_members'
  );
}

const PENDING_COLLECTION_MEMBER_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, normalizedUsername: 1 },
    name: 'pending_members_collection_username',
    unique: true,
  },
  { key: { normalizedUsername: 1 }, name: 'pending_members_username' },
];

let pendingCollectionMemberIndexesPromise: Promise<void> | null = null;

export async function ensurePendingCollectionMemberIndexes(): Promise<void> {
  if (!pendingCollectionMemberIndexesPromise) {
    pendingCollectionMemberIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<PendingCollectionMemberDocument>(
            getPendingCollectionMembersName(),
          )
          .createIndexes(PENDING_COLLECTION_MEMBER_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        pendingCollectionMemberIndexesPromise = null;
        throw error;
      });
  }
  return pendingCollectionMemberIndexesPromise;
}

function schedulePendingCollectionMemberIndexes(): void {
  void ensurePendingCollectionMemberIndexes().catch((error) => {
    console.warn(
      '[users-repository] Failed to ensure pending member indexes',
      error,
    );
  });
}

async function getPendingCollectionMembersCollection(): Promise<
  Collection<PendingCollectionMemberDocument>
> {
  const db = await getDatabase();
  schedulePendingCollectionMemberIndexes();
  return db.collection<PendingCollectionMemberDocument>(
    getPendingCollectionMembersName(),
  );
}

function stripLegacyDiscordDiscriminator(username: string): string {
  return username.replace(/#\d{4}$/u, '');
}

export function normalizeDiscordUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = stripLegacyDiscordDiscriminator(
    value.trim().replace(/^@+/u, ''),
  ).trim();
  return trimmed.length ? trimmed.toLowerCase() : null;
}

function displayDiscordUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = stripLegacyDiscordDiscriminator(
    value.trim().replace(/^@+/u, ''),
  ).trim();
  return trimmed.length ? trimmed : null;
}

function sanitizeCollectionPermission(
  collectionId: string,
  permission: CollectionPermission | null | undefined,
): CollectionPermission | null {
  const trimmed = collectionId.trim();
  if (!trimmed || !permission || typeof permission !== 'object') return null;
  const sanitized = normalizeCollectionPermissions({ [trimmed]: permission });
  return sanitized[trimmed] ?? null;
}

export async function setUserCollectionPermission(
  userId: string,
  collectionId: string,
  permission: CollectionPermission | null | undefined,
): Promise<CollectionPermission | null> {
  const collection = await getUsersCollection();
  const now = new Date();
  const trimmedId = collectionId.trim();
  if (!trimmedId) return null;

  const sanitized = sanitizeCollectionPermission(trimmedId, permission);
  const key = `collectionPermissions.${trimmedId}`;
  if (!sanitized) {
    await collection.updateOne({ userId }, {
      $unset: { [key]: '' },
      $pull: { collections: trimmedId },
      $set: { updatedAt: now },
    } as Document);
    return null;
  }

  await collection.updateOne(
    { userId },
    {
      $set: { [key]: sanitized, updatedAt: now },
      $addToSet: { collections: trimmedId },
    },
    { upsert: false },
  );
  return sanitized;
}

function toCollectionMemberSummary(
  user: WithId<UserDocument> | UserDocument,
  collectionId: string,
): CollectionMemberSummary | null {
  const role = getUserCollectionRole(user, collectionId);
  if (!role) return null;
  return {
    userId: user.userId,
    username: user.username,
    displayName: user.globalName || user.username,
    discriminator: user.discriminator ?? null,
    avatar: user.avatar ?? null,
    email: user.email ?? null,
    role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function listCollectionMembers(
  collectionId: string,
): Promise<CollectionMemberSummary[]> {
  const trimmedId = collectionId.trim();
  if (!trimmedId) return [];
  const collection = await getUsersCollection();
  const permissionKey = `collectionPermissions.${trimmedId}`;
  const users = await collection
    .find(
      {
        $or: [
          { collections: trimmedId },
          { [permissionKey]: { $exists: true } },
        ],
      },
      {
        projection: {
          userId: 1,
          username: 1,
          globalName: 1,
          discriminator: 1,
          avatar: 1,
          email: 1,
          collections: 1,
          collectionPermissions: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    )
    .sort({ username: 1 })
    .toArray();
  return users
    .map((user) => toCollectionMemberSummary(user, trimmedId))
    .filter((user): user is CollectionMemberSummary => Boolean(user));
}

function toPendingCollectionMemberSummary(
  document:
    | WithId<PendingCollectionMemberDocument>
    | PendingCollectionMemberDocument,
): PendingCollectionMemberSummary {
  return {
    collectionId: document.collectionId,
    username: document.username,
    normalizedUsername: document.normalizedUsername,
    role: document.role,
    createdBy: document.createdBy ?? null,
    createdByName: document.createdByName ?? null,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

export async function listPendingCollectionMembers(
  collectionId: string,
): Promise<PendingCollectionMemberSummary[]> {
  const trimmedId = collectionId.trim();
  if (!trimmedId) return [];
  const collection = await getPendingCollectionMembersCollection();
  const documents = await collection
    .find({ collectionId: trimmedId })
    .sort({ username: 1 })
    .toArray();
  return documents.map(toPendingCollectionMemberSummary);
}

export async function upsertPendingCollectionMemberByUsername(input: {
  collectionId: string;
  username: string;
  role: CollectionRole;
  createdBy?: string | null;
  createdByName?: string | null;
}): Promise<PendingCollectionMemberSummary | null> {
  const collectionId = input.collectionId.trim();
  const username = displayDiscordUsername(input.username);
  const normalizedUsername = normalizeDiscordUsername(input.username);
  if (!collectionId || !username || !normalizedUsername) return null;

  const collection = await getPendingCollectionMembersCollection();
  const now = new Date();
  await collection.updateOne(
    { collectionId, normalizedUsername },
    {
      $set: {
        collectionId,
        username,
        normalizedUsername,
        role: input.role,
        createdBy: input.createdBy ?? null,
        createdByName: input.createdByName ?? null,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  const document = await collection.findOne({
    collectionId,
    normalizedUsername,
  });
  return document ? toPendingCollectionMemberSummary(document) : null;
}

function higherCollectionRole(
  a: CollectionRole | null,
  b: CollectionRole,
): CollectionRole {
  return a && collectionRoleRank(a) >= collectionRoleRank(b) ? a : b;
}

export async function applyPendingCollectionPermissionsForDiscordUser(
  userId: string,
  username: string,
): Promise<UserDocument | null> {
  const normalizedUsername = normalizeDiscordUsername(username);
  if (!normalizedUsername) return getUserById(userId);
  const [usersCollection, pendingCollection] = await Promise.all([
    getUsersCollection(),
    getPendingCollectionMembersCollection(),
  ]);
  const pending = await pendingCollection
    .find({ normalizedUsername })
    .toArray();
  if (!pending.length) return getUserById(userId);

  const existingUser = await usersCollection.findOne({ userId });
  if (!existingUser) return null;
  const collections = new Set(normalizeCollections(existingUser.collections));
  const collectionPermissions = normalizeCollectionPermissions(
    existingUser.collectionPermissions,
  );
  for (const pendingGrant of pending) {
    const collectionId = pendingGrant.collectionId.trim();
    if (!collectionId) continue;
    const currentRole = getUserCollectionRole(
      { collections: Array.from(collections), collectionPermissions },
      collectionId,
    );
    const nextRole = higherCollectionRole(currentRole, pendingGrant.role);
    collections.add(collectionId);
    collectionPermissions[collectionId] = permissionForRole(nextRole);
  }

  await usersCollection.updateOne(
    { userId },
    {
      $set: {
        collections: Array.from(collections),
        collectionPermissions,
        updatedAt: new Date(),
      },
    },
  );
  await pendingCollection.deleteMany({ normalizedUsername });
  return getUserById(userId);
}

export async function countCollectionOwners(
  collectionId: string,
): Promise<number> {
  const trimmedId = collectionId.trim();
  if (!trimmedId) return 0;
  const collection = await getUsersCollection();
  return collection.countDocuments({
    [`collectionPermissions.${trimmedId}.role`]: 'owner',
  });
}

export async function setUserCollectionRole(
  userId: string,
  collectionId: string,
  role: CollectionRole | null,
): Promise<CollectionPermission | null> {
  return setUserCollectionPermission(
    userId,
    collectionId,
    role === null ? null : permissionForRole(role),
  );
}
