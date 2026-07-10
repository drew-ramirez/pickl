import { env } from '$env/dynamic/private';
import {
  ObjectId,
  type Collection,
  type Document,
  type Filter,
  type IndexDescription,
  type WithId,
} from 'mongodb';
import { getDatabase } from '../client';
import { bumpCacheDomainVersionLater } from '../../cache';
import {
  normalizeCollectionTheme,
  type CollectionTheme,
} from '$lib/types/collection-theme';

export interface CollectionDocument extends Document {
  collectionId: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  collectionTheme?: CollectionTheme | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UpsertCollectionPayload {
  collectionId?: string;
  name: string;
  description?: string | null;
  slug?: string | null;
}

export interface CollectionSummary {
  collectionId: string;
  name: string;
  description?: string | null;
  slug?: string | null;
  collectionTheme?: CollectionTheme | null;
  createdAt?: Date;
  updatedAt?: Date;
}

function getCollectionName(): string {
  return env.MONGODB_COLLECTIONS_COLLECTION || 'collections';
}

const COLLECTION_INDEXES: IndexDescription[] = [
  { key: { collectionId: 1 }, name: 'collections_collection_id', unique: true },
  {
    key: { slug: 1 },
    name: 'collections_slug',
    unique: true,
    partialFilterExpression: { slug: { $type: 'string' } },
  },
  { key: { createdAt: -1, name: 1 }, name: 'collections_created_name' },
];

let collectionIndexesPromise: Promise<void> | null = null;

export async function ensureCollectionIndexes(): Promise<void> {
  if (!collectionIndexesPromise) {
    collectionIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<CollectionDocument>(getCollectionName())
          .createIndexes(COLLECTION_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        collectionIndexesPromise = null;
        throw error;
      });
  }

  return collectionIndexesPromise;
}

function scheduleCollectionIndexes(): void {
  void ensureCollectionIndexes().catch((error) => {
    console.warn(
      '[collections-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

function normalizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function getCollectionsCollection(): Promise<
  Collection<CollectionDocument>
> {
  const db = await getDatabase();
  scheduleCollectionIndexes();
  return db.collection<CollectionDocument>(getCollectionName());
}

function toCollectionSummary(
  document: WithId<CollectionDocument>,
): CollectionSummary {
  const { _id, ...rest } = document;
  return {
    ...rest,
    collectionTheme: normalizeCollectionTheme(rest.collectionTheme) ?? null,
  };
}

export async function listCollections(
  filter: Filter<CollectionDocument> = {},
): Promise<CollectionSummary[]> {
  const collection = await getCollectionsCollection();
  const cursor = collection.find(filter).sort({ createdAt: -1, name: 1 });
  const documents = (await cursor.toArray()) as WithId<CollectionDocument>[];

  return documents.map(toCollectionSummary);
}

export async function getCollectionById(
  collectionId: string,
): Promise<CollectionSummary | null> {
  const collection = await getCollectionsCollection();
  const document = await collection.findOne({ collectionId });
  if (!document) return null;
  return toCollectionSummary(document);
}

export async function getCollectionBySlug(
  slug: string,
): Promise<CollectionSummary | null> {
  const collection = await getCollectionsCollection();
  const document = await collection.findOne({ slug });
  if (!document) return null;
  return toCollectionSummary(document);
}

export async function upsertCollection(
  payload: UpsertCollectionPayload,
): Promise<CollectionSummary> {
  const collection = await getCollectionsCollection();
  const now = new Date();
  const providedId =
    typeof payload.collectionId === 'string' &&
    payload.collectionId.trim().length
      ? payload.collectionId.trim()
      : null;
  const collectionId =
    providedId ?? normalizeSegment(payload.name || `collection-${Date.now()}`);
  const slug =
    typeof payload.slug === 'string' && payload.slug.trim().length
      ? normalizeSegment(payload.slug)
      : normalizeSegment(collectionId);

  await collection.updateOne(
    { collectionId },
    {
      $set: {
        collectionId,
        name: payload.name,
        description: payload.description ?? null,
        slug,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );

  bumpCacheDomainVersionLater('collection', [
    collectionId.trim().toLowerCase(),
  ]);

  return {
    collectionId,
    name: payload.name,
    description: payload.description ?? null,
    slug,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateCollectionTheme(
  collectionId: string,
  collectionTheme: CollectionTheme | null,
): Promise<CollectionSummary | null> {
  const trimmedId = collectionId.trim();
  if (!trimmedId.length) return null;
  const collection = await getCollectionsCollection();
  const now = new Date();

  const result = await collection.findOneAndUpdate(
    { collectionId: trimmedId },
    {
      $set: {
        collectionTheme,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' },
  );

  const document =
    result && 'value' in result
      ? (result.value as WithId<CollectionDocument> | null)
      : (result as WithId<CollectionDocument> | null);
  if (!document) return null;
  bumpCacheDomainVersionLater('collection', [trimmedId.toLowerCase()]);
  return toCollectionSummary(document);
}
