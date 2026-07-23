import { env } from '$env/dynamic/private';
import type { Collection, IndexDescription, WithId } from 'mongodb';
import { bumpCacheDomainVersionLater } from '$lib/server/cache';
import {
  collectionPlayerAliasKey,
  normalizeCollectionPlayerAliasName,
  normalizeCollectionPlayerPeakRank,
  normalizeCollectionPlayerRole,
} from '$lib/types/collection-player';
import type { Role } from '$lib/types/player';
import { getDatabase } from '../client';

export interface CollectionPersonPreferenceDocument {
  collectionId: string;
  subjectKey: string;
  displayName: string;
  peakRank: string | null;
  primaryRole: Role;
  secondaryRole: Role;
  createdAt?: Date;
  updatedAt?: Date;
}

export type CollectionPersonPreferenceJson = Omit<
  CollectionPersonPreferenceDocument,
  'createdAt' | 'updatedAt'
> & {
  createdAt: string | null;
  updatedAt: string | null;
};

export type UpdateCollectionPersonPreferenceInput = {
  collectionId: string;
  subjectKey: string;
  displayName?: string | null;
  peakRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
};

function getCollectionName(): string {
  return (
    env.MONGODB_COLLECTION_PERSON_PREFERENCES_COLLECTION ||
    'collection_person_preferences'
  );
}

const COLLECTION_PERSON_PREFERENCE_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, subjectKey: 1 },
    name: 'collection_person_preferences_collection_subject',
    unique: true,
  },
  {
    key: { collectionId: 1, updatedAt: -1 },
    name: 'collection_person_preferences_updated',
  },
];

let indexesPromise: Promise<void> | null = null;

export async function ensureCollectionPersonPreferenceIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<CollectionPersonPreferenceDocument>(getCollectionName())
          .createIndexes(COLLECTION_PERSON_PREFERENCE_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        indexesPromise = null;
        throw error;
      });
  }

  return indexesPromise;
}

function scheduleIndexes(): void {
  void ensureCollectionPersonPreferenceIndexes().catch((error) => {
    console.warn(
      '[collection-person-preferences] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getCollection(): Promise<
  Collection<CollectionPersonPreferenceDocument>
> {
  const db = await getDatabase();
  scheduleIndexes();
  return db.collection<CollectionPersonPreferenceDocument>(getCollectionName());
}

export function collectionPersonPreferenceKey(value: unknown): string {
  return collectionPlayerAliasKey(value);
}

function sanitizeSubjectKey(value: unknown): string {
  return collectionPersonPreferenceKey(value);
}

function sanitizeDisplayName(value: unknown, fallback: string): string {
  return normalizeCollectionPlayerAliasName(value) || fallback;
}

export function serializeCollectionPersonPreference(
  preference: CollectionPersonPreferenceDocument,
): CollectionPersonPreferenceJson {
  return {
    ...preference,
    peakRank: normalizeCollectionPlayerPeakRank(preference.peakRank),
    primaryRole: normalizeCollectionPlayerRole(preference.primaryRole) ?? 'N/A',
    secondaryRole:
      normalizeCollectionPlayerRole(preference.secondaryRole) ?? 'N/A',
    createdAt:
      preference.createdAt instanceof Date
        ? preference.createdAt.toISOString()
        : null,
    updatedAt:
      preference.updatedAt instanceof Date
        ? preference.updatedAt.toISOString()
        : null,
  };
}

export async function listCollectionPersonPreferences(
  collectionId: string,
): Promise<CollectionPersonPreferenceDocument[]> {
  const trimmedId = collectionId.trim();
  if (!trimmedId) return [];

  const collection = await getCollection();
  const documents = await collection
    .find({ collectionId: trimmedId })
    .toArray();
  return documents.map(({ _id, ...document }) => ({
    ...(document as CollectionPersonPreferenceDocument),
    peakRank: normalizeCollectionPlayerPeakRank(document.peakRank),
  }));
}

export async function updateCollectionPersonPreference(
  input: UpdateCollectionPersonPreferenceInput,
): Promise<CollectionPersonPreferenceDocument | null> {
  const collectionId = input.collectionId.trim();
  const subjectKey = sanitizeSubjectKey(input.subjectKey);
  if (!collectionId || !subjectKey) return null;

  const collection = await getCollection();
  const existing = await collection.findOne({ collectionId, subjectKey });
  const now = new Date();
  const fallbackDisplayName = existing?.displayName ?? input.subjectKey.trim();
  const displayName = sanitizeDisplayName(
    input.displayName,
    fallbackDisplayName,
  );
  const peakRank =
    input.peakRank === undefined
      ? normalizeCollectionPlayerPeakRank(existing?.peakRank)
      : normalizeCollectionPlayerPeakRank(input.peakRank);
  const primaryRole =
    input.primaryRole === undefined
      ? (existing?.primaryRole ?? 'N/A')
      : (normalizeCollectionPlayerRole(input.primaryRole) ?? 'N/A');
  const secondaryRole =
    input.secondaryRole === undefined
      ? (existing?.secondaryRole ?? 'N/A')
      : (normalizeCollectionPlayerRole(input.secondaryRole) ?? 'N/A');

  const next: CollectionPersonPreferenceDocument = {
    collectionId,
    subjectKey,
    displayName,
    peakRank,
    primaryRole,
    secondaryRole,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await collection.updateOne(
    { collectionId, subjectKey },
    {
      $set: {
        collectionId,
        subjectKey,
        displayName,
        peakRank,
        primaryRole,
        secondaryRole,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  bumpCacheDomainVersionLater('collection', [collectionId.toLowerCase()]);

  return next;
}
