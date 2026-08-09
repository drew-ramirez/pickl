import { env } from '$env/dynamic/private';
import {
  GridFSBucket,
  ObjectId,
  type Collection,
  type Document,
  type IndexDescription,
  type WithId,
} from 'mongodb';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { getDatabase } from '../client';
import type { ParserConfig } from '../../parser-input';
import { safeParserError } from '../../parser-input';
import { setPendingMatchStatusForParserJob } from '../pending-matches-repository';

export type ParserJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled';

export interface ParserJobFile {
  fileId: ObjectId;
  slot: number;
  name: string;
  type: string;
  size: number;
}

export interface ParserJobDocument extends Document {
  collectionId: string;
  status: ParserJobStatus;
  config?: ParserConfig | null;
  files: ParserJobFile[];
  submitter: {
    userId: string;
    username: string;
  };
  pendingMatchId?: string | null;
  result?: Record<string, unknown> | null;
  diagnostics?: Record<string, unknown> | null;
  error?: string | null;
  attempts: number;
  lockId?: string | null;
  lockedAt?: Date | null;
  lockExpiresAt?: Date | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ParserJobUploadFile = {
  slot: number;
  name: string;
  type: string;
  size: number;
  buffer: Buffer;
};

export type ParserJobSummary = {
  jobId: string;
  collectionId: string;
  status: ParserJobStatus;
  submitter: ParserJobDocument['submitter'];
  files: Array<Omit<ParserJobFile, 'fileId'> & { fileId: string }>;
  error: string | null;
  result?: Record<string, unknown> | null;
  diagnostics?: Record<string, unknown> | null;
  attempts: number;
  queuePosition: number | null;
  pendingMatchId: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

function getCollectionName(): string {
  return env.MONGODB_PARSE_JOBS_COLLECTION || 'parse_jobs';
}

function getBucketName(): string {
  return env.MONGODB_PARSE_JOB_FILES_BUCKET || 'parse_job_files';
}

const PARSER_JOB_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, createdAt: -1 },
    name: 'parse_jobs_collection_created',
  },
  {
    key: { collectionId: 1, status: 1, createdAt: -1 },
    name: 'parse_jobs_collection_status',
  },
  { key: { status: 1, createdAt: 1 }, name: 'parse_jobs_status_created' },
  { key: { lockExpiresAt: 1 }, name: 'parse_jobs_lock_expires' },
  {
    key: { 'submitter.userId': 1, createdAt: -1 },
    name: 'parse_jobs_submitter_created',
  },
];

let parserJobIndexesPromise: Promise<void> | null = null;

export async function ensureParserJobIndexes(): Promise<void> {
  if (!parserJobIndexesPromise) {
    parserJobIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<ParserJobDocument>(getCollectionName())
          .createIndexes(PARSER_JOB_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        parserJobIndexesPromise = null;
        throw error;
      });
  }

  return parserJobIndexesPromise;
}

function scheduleParserJobIndexes(): void {
  void ensureParserJobIndexes().catch((error) => {
    console.warn(
      '[parser-jobs-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getParserJobsCollection(): Promise<
  Collection<ParserJobDocument>
> {
  const db = await getDatabase();
  scheduleParserJobIndexes();
  return db.collection<ParserJobDocument>(getCollectionName());
}

async function getParserJobBucket(): Promise<GridFSBucket> {
  const db = await getDatabase();
  return new GridFSBucket(db, { bucketName: getBucketName() });
}

function objectIdFromString(value: string): ObjectId | null {
  return ObjectId.isValid(value) ? new ObjectId(value) : null;
}

function unwrapFindOneAndUpdateResult<T>(
  result: T | { value?: T | null } | null,
): T | null {
  if (result && typeof result === 'object' && 'value' in result) {
    return result.value ?? null;
  }
  return result as T | null;
}

async function uploadBuffer(file: ParserJobUploadFile): Promise<ObjectId> {
  const bucket = await getParserJobBucket();
  const upload = bucket.openUploadStream(file.name, {
    contentType: file.type,
    metadata: {
      slot: file.slot,
      size: file.size,
    },
  });
  await pipeline(Readable.from(file.buffer), upload);
  return upload.id as ObjectId;
}

export async function createParserJob(params: {
  collectionId: string;
  config?: ParserConfig | null;
  files: ParserJobUploadFile[];
  submitter: ParserJobDocument['submitter'];
  pendingMatchId?: string | null;
}): Promise<WithId<ParserJobDocument>> {
  const collection = await getParserJobsCollection();
  const now = new Date();
  const storedFiles: ParserJobFile[] = [];

  try {
    for (const file of params.files) {
      const fileId = await uploadBuffer(file);
      storedFiles.push({
        fileId,
        slot: file.slot,
        name: file.name,
        type: file.type,
        size: file.size,
      });
    }

    const document: ParserJobDocument = {
      collectionId: params.collectionId,
      status: 'queued',
      config: params.config ?? null,
      files: storedFiles,
      submitter: params.submitter,
      pendingMatchId: params.pendingMatchId ?? null,
      result: null,
      diagnostics: null,
      error: null,
      attempts: 0,
      lockId: null,
      lockedAt: null,
      lockExpiresAt: null,
      startedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const result = await collection.insertOne(document);
    return { _id: result.insertedId, ...document };
  } catch (error) {
    await deleteParserJobFiles(storedFiles).catch(() => undefined);
    throw error;
  }
}

export async function deleteParserJobFiles(
  files: ParserJobFile[],
): Promise<void> {
  if (!files.length) return;
  const bucket = await getParserJobBucket();
  await Promise.all(
    files.map((file) => bucket.delete(file.fileId).catch(() => undefined)),
  );
}

export async function downloadParserJobFile(
  fileId: ObjectId,
  targetPath: string,
): Promise<void> {
  const bucket = await getParserJobBucket();
  await pipeline(
    bucket.openDownloadStream(fileId),
    createWriteStream(targetPath),
  );
}

export async function readParserJobFile(fileId: ObjectId): Promise<Buffer> {
  const bucket = await getParserJobBucket();
  const chunks: Buffer[] = [];
  for await (const chunk of bucket.openDownloadStream(fileId)) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function getParserJob(
  collectionId: string,
  jobId: string,
): Promise<WithId<ParserJobDocument> | null> {
  const _id = objectIdFromString(jobId);
  if (!_id) return null;
  const collection = await getParserJobsCollection();
  return collection.findOne({ _id, collectionId });
}

export async function listParserJobs(
  collectionId: string,
  limit = 25,
): Promise<WithId<ParserJobDocument>[]> {
  const collection = await getParserJobsCollection();
  const effectiveLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  return collection
    .find({ collectionId })
    .sort({ createdAt: -1 })
    .limit(effectiveLimit)
    .toArray();
}

export async function getParserJobQueuePosition(
  job: ParserJobDocument,
): Promise<number | null> {
  if (job.status !== 'queued') return null;
  const collection = await getParserJobsCollection();
  const before = await collection.countDocuments({
    collectionId: job.collectionId,
    status: 'queued',
    createdAt: { $lte: job.createdAt },
  });
  return Math.max(1, before);
}

export async function claimNextParserJob(options?: {
  lockMs?: number;
  maxAttempts?: number;
}): Promise<WithId<ParserJobDocument> | null> {
  const collection = await getParserJobsCollection();
  const now = new Date();
  const lockMs = Math.max(30_000, options?.lockMs ?? 1000 * 60 * 5);
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 3);
  const lockId = crypto.randomUUID();
  const result = await collection.findOneAndUpdate(
    {
      $or: [
        { status: 'queued', attempts: { $lt: maxAttempts } },
        {
          status: 'running',
          attempts: { $lt: maxAttempts },
          lockExpiresAt: { $lt: now },
        },
      ],
    },
    {
      $set: {
        status: 'running',
        lockId,
        lockedAt: now,
        lockExpiresAt: new Date(now.getTime() + lockMs),
        startedAt: now,
        updatedAt: now,
        error: null,
      },
      $inc: { attempts: 1 },
    },
    {
      sort: { status: 1, createdAt: 1 },
      returnDocument: 'after',
    },
  );
  return unwrapFindOneAndUpdateResult(result);
}

export async function completeParserJob(params: {
  jobId: ObjectId;
  lockId: string;
  result: Record<string, unknown>;
  diagnostics?: Record<string, unknown> | null;
}): Promise<boolean> {
  const collection = await getParserJobsCollection();
  const now = new Date();
  const update = await collection.updateOne(
    { _id: params.jobId, lockId: params.lockId, status: 'running' },
    {
      $set: {
        status: 'succeeded',
        result: params.result,
        diagnostics: params.diagnostics ?? null,
        error: null,
        completedAt: now,
        updatedAt: now,
      },
      $unset: {
        lockId: '',
        lockedAt: '',
        lockExpiresAt: '',
      },
    },
  );
  const completed = update.modifiedCount > 0;
  if (completed) {
    await setPendingMatchStatusForParserJob(
      params.jobId.toString(),
      'ready_for_review',
    );
  }
  return completed;
}

export async function failParserJob(params: {
  jobId: ObjectId;
  lockId: string;
  error: unknown;
}): Promise<boolean> {
  const collection = await getParserJobsCollection();
  const now = new Date();
  const update = await collection.updateOne(
    { _id: params.jobId, lockId: params.lockId, status: 'running' },
    {
      $set: {
        status: 'failed',
        error: safeParserError(params.error),
        completedAt: now,
        updatedAt: now,
      },
      $unset: {
        lockId: '',
        lockedAt: '',
        lockExpiresAt: '',
      },
    },
  );
  const failed = update.modifiedCount > 0;
  if (failed) {
    await setPendingMatchStatusForParserJob(
      params.jobId.toString(),
      'awaiting_screenshots',
    );
  }
  return failed;
}

export async function cancelParserJob(
  collectionId: string,
  jobId: string,
): Promise<boolean> {
  const _id = objectIdFromString(jobId);
  if (!_id) return false;
  const collection = await getParserJobsCollection();
  const now = new Date();
  const update = await collection.updateOne(
    { _id, collectionId, status: 'queued' },
    {
      $set: {
        status: 'canceled',
        updatedAt: now,
        completedAt: now,
      },
    },
  );
  const canceled = update.modifiedCount > 0;
  if (canceled) {
    await setPendingMatchStatusForParserJob(jobId, 'awaiting_screenshots');
  }
  return canceled;
}

export async function serializeParserJob(
  job: WithId<ParserJobDocument>,
  options?: { includeResult?: boolean },
): Promise<ParserJobSummary> {
  return {
    jobId: job._id.toString(),
    collectionId: job.collectionId,
    status: job.status,
    submitter: job.submitter,
    files: job.files.map((file) => ({
      fileId: file.fileId.toString(),
      slot: file.slot,
      name: file.name,
      type: file.type,
      size: file.size,
    })),
    error: job.error ?? null,
    result: options?.includeResult ? (job.result ?? null) : undefined,
    diagnostics: job.diagnostics ?? null,
    attempts: job.attempts,
    queuePosition: await getParserJobQueuePosition(job),
    pendingMatchId: job.pendingMatchId ?? null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    startedAt: job.startedAt?.toISOString?.() ?? null,
    completedAt: job.completedAt?.toISOString?.() ?? null,
  };
}
