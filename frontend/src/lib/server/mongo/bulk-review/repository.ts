import { env } from '$env/dynamic/private';
import {
  GridFSBucket,
  ObjectId,
  type Collection,
  type Document,
  type IndexDescription,
  type WithId,
} from 'mongodb';
import type {
  BulkReviewCandidatePayload,
  BulkReviewSlot,
} from '$lib/domain/bulk-import-review';
import { getDatabase } from '../client';

export type BulkReviewStatus = 'pending_review' | 'completed';

export interface BulkReviewFile {
  fileId: ObjectId;
  name: string;
  type: string;
  size: number;
  width: number | null;
  height: number | null;
}

export interface BulkReviewEntryDocument extends Document {
  collectionId: string;
  batchId: string;
  gameKey: string;
  sourceFolder: string;
  sourceHash: string;
  status: BulkReviewStatus;
  candidatePayload: BulkReviewCandidatePayload;
  reviewSlots: BulkReviewSlot[];
  scoreboard: BulkReviewFile;
  savedGameSlug?: string | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type BulkReviewSummary = {
  entryId: string;
  batchId: string;
  gameKey: string;
  status: BulkReviewStatus;
  unresolvedBans: number;
  unresolvedPlayers: number;
  savedGameSlug: string | null;
};

export type SerializedBulkReviewEntry = BulkReviewSummary & {
  sourceFolder: string;
  sourceHash: string;
  candidatePayload: BulkReviewCandidatePayload;
  reviewSlots: BulkReviewSlot[];
  scoreboard: Omit<BulkReviewFile, 'fileId'>;
};

const INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, batchId: 1, gameKey: 1 },
    name: 'bulk_review_collection_batch_game',
    unique: true,
  },
  {
    key: { collectionId: 1, status: 1, gameKey: 1 },
    name: 'bulk_review_collection_status_game',
  },
];

function collectionName(): string {
  return env.MONGODB_BULK_REVIEW_COLLECTION || 'bulk_import_reviews';
}

function bucketName(): string {
  return env.MONGODB_BULK_REVIEW_FILES_BUCKET || 'bulk_import_review_files';
}

let indexesPromise: Promise<void> | null = null;

async function entriesCollection(): Promise<
  Collection<BulkReviewEntryDocument>
> {
  const db = await getDatabase();
  if (!indexesPromise) {
    indexesPromise = db
      .collection<BulkReviewEntryDocument>(collectionName())
      .createIndexes(INDEXES)
      .then(() => undefined)
      .catch((error) => {
        indexesPromise = null;
        throw error;
      });
  }
  void indexesPromise.catch((error) => {
    console.warn('[bulk-review] Failed to ensure MongoDB indexes', error);
  });
  return db.collection<BulkReviewEntryDocument>(collectionName());
}

function objectId(value: string): ObjectId | null {
  return ObjectId.isValid(value) ? new ObjectId(value) : null;
}

function summary(entry: WithId<BulkReviewEntryDocument>): BulkReviewSummary {
  return {
    entryId: entry._id.toString(),
    batchId: entry.batchId,
    gameKey: entry.gameKey,
    status: entry.status,
    unresolvedBans: entry.reviewSlots.filter((slot) => slot.kind === 'ban')
      .length,
    unresolvedPlayers: entry.reviewSlots.filter(
      (slot) => slot.kind === 'player',
    ).length,
    savedGameSlug: entry.savedGameSlug ?? null,
  };
}

export async function listBulkReviewEntries(
  collectionId: string,
): Promise<WithId<BulkReviewEntryDocument>[]> {
  const collection = await entriesCollection();
  return collection
    .find({ collectionId })
    .sort({ status: -1, gameKey: 1, _id: 1 })
    .limit(250)
    .toArray();
}

export async function getBulkReviewEntry(
  collectionId: string,
  entryId: string,
): Promise<WithId<BulkReviewEntryDocument> | null> {
  const _id = objectId(entryId);
  if (!_id) return null;
  return (await entriesCollection()).findOne({ _id, collectionId });
}

export function serializeBulkReviewSummary(
  entry: WithId<BulkReviewEntryDocument>,
): BulkReviewSummary {
  return summary(entry);
}

export function serializeBulkReviewEntry(
  entry: WithId<BulkReviewEntryDocument>,
): SerializedBulkReviewEntry {
  return {
    ...summary(entry),
    sourceFolder: entry.sourceFolder,
    sourceHash: entry.sourceHash,
    candidatePayload: entry.candidatePayload,
    reviewSlots: entry.reviewSlots,
    scoreboard: {
      name: entry.scoreboard.name,
      type: entry.scoreboard.type,
      size: entry.scoreboard.size,
      width: entry.scoreboard.width,
      height: entry.scoreboard.height,
    },
  };
}

export async function readBulkReviewScoreboard(
  fileId: ObjectId,
): Promise<Buffer> {
  const db = await getDatabase();
  const bucket = new GridFSBucket(db, { bucketName: bucketName() });
  const chunks: Buffer[] = [];
  for await (const chunk of bucket.openDownloadStream(fileId)) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function completeBulkReviewEntry(params: {
  collectionId: string;
  entryId: string;
  sourceHash: string;
  savedGameSlug: string;
}): Promise<boolean> {
  const _id = objectId(params.entryId);
  if (!_id) return false;
  const now = new Date();
  const result = await (
    await entriesCollection()
  ).updateOne(
    {
      _id,
      collectionId: params.collectionId,
      sourceHash: params.sourceHash,
      status: 'pending_review',
    },
    {
      $set: {
        status: 'completed',
        savedGameSlug: params.savedGameSlug,
        completedAt: now,
        updatedAt: now,
      },
    },
  );
  return result.modifiedCount === 1;
}
