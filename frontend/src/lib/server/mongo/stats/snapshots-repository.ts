import { env } from '$env/dynamic/private';
import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import type { StatsPageData } from '../../stats/types';

export interface StatsSnapshotDocument extends Document {
  collectionId: string;
  scopeKey: string;
  data: StatsPageData;
  computedAt: Date;
  expiresAt: Date | null;
}

function getCollectionName(): string {
  return env.MONGODB_STATS_SNAPSHOTS_COLLECTION || 'stats_snapshots';
}

const STATS_SNAPSHOT_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, scopeKey: 1 },
    name: 'stats_snapshots_collection_scope',
    unique: true,
  },
  {
    key: { expiresAt: 1 },
    name: 'stats_snapshots_expires_at',
    expireAfterSeconds: 0,
  },
];

let statsSnapshotIndexesPromise: Promise<void> | null = null;

async function getSnapshotsCollection(): Promise<
  Collection<StatsSnapshotDocument>
> {
  const db = await getDatabase();
  return db.collection<StatsSnapshotDocument>(getCollectionName());
}

export async function ensureStatsSnapshotIndexes(): Promise<void> {
  if (!statsSnapshotIndexesPromise) {
    statsSnapshotIndexesPromise = getSnapshotsCollection()
      .then((collection) => collection.createIndexes(STATS_SNAPSHOT_INDEXES))
      .then(() => undefined)
      .catch((error) => {
        statsSnapshotIndexesPromise = null;
        throw error;
      });
  }

  return statsSnapshotIndexesPromise;
}

function scheduleStatsSnapshotIndexes(): void {
  void ensureStatsSnapshotIndexes().catch((error) => {
    console.warn('[stats-snapshots] Failed to ensure MongoDB indexes', error);
  });
}

export async function getStatsSnapshot(
  collectionId: string,
  scopeKey: string,
): Promise<StatsSnapshotDocument | null> {
  const collection = await getSnapshotsCollection();
  scheduleStatsSnapshotIndexes();
  const snapshot = await collection.findOne({ collectionId, scopeKey });
  return snapshot ?? null;
}

export async function saveStatsSnapshot(options: {
  collectionId: string;
  scopeKey: string;
  data: StatsPageData;
  ttlMs?: number | null;
}): Promise<StatsSnapshotDocument> {
  const collection = await getSnapshotsCollection();
  scheduleStatsSnapshotIndexes();
  const now = new Date();
  const expiresAt =
    typeof options.ttlMs === 'number' &&
    Number.isFinite(options.ttlMs) &&
    options.ttlMs > 0
      ? new Date(now.getTime() + options.ttlMs)
      : null;

  const result = await collection.findOneAndUpdate(
    { collectionId: options.collectionId, scopeKey: options.scopeKey },
    {
      $set: {
        data: options.data,
        computedAt: now,
        expiresAt,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const value = result?.value;
  if (value) {
    return value as WithId<StatsSnapshotDocument>;
  }

  return {
    collectionId: options.collectionId,
    scopeKey: options.scopeKey,
    data: options.data,
    computedAt: now,
    expiresAt,
  };
}
