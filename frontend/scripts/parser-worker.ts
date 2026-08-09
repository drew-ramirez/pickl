import 'dotenv/config';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import {
  GridFSBucket,
  MongoClient,
  ObjectId,
  ServerApiVersion,
  type Collection,
  type Document,
  type WithId,
} from 'mongodb';
import { runParserCli } from '../src/lib/server/parser-runner';
import { safeParserError } from '../src/lib/server/parser-input';

type ParserJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'canceled';

export type ParserJobFile = {
  fileId: ObjectId;
  slot: number;
  name: string;
  type: string;
  size: number;
};

type ParserJobDocument = Document & {
  collectionId: string;
  status: ParserJobStatus;
  config?: Record<string, unknown> | null;
  diagnostics?: Record<string, unknown> | null;
  files: ParserJobFile[];
  pendingMatchId?: string | null;
  attempts: number;
  lockId?: string | null;
  createdAt: Date;
};

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_PARSE_JOBS_COLLECTION = 'parse_jobs',
  MONGODB_PARSE_JOB_FILES_BUCKET = 'parse_job_files',
  MONGODB_PENDING_MATCHES_COLLECTION = 'pending_matches',
} = process.env;

const MIN_PARSER_TIMEOUT_MS = 60_000;
const DEFAULT_PARSER_TIMEOUT_MS = 1000 * 60 * 12;

export function parserTimeoutMsFromEnv(value: string | undefined): number {
  const parsed = Number(value ?? DEFAULT_PARSER_TIMEOUT_MS);
  return Math.max(
    MIN_PARSER_TIMEOUT_MS,
    Number.isFinite(parsed) ? parsed : DEFAULT_PARSER_TIMEOUT_MS,
  );
}

const parserTimeoutMs = parserTimeoutMsFromEnv(
  process.env.PARSER_WORKER_TIMEOUT_MS,
);
const pollMs = Math.max(
  1000,
  Number(process.env.PARSER_WORKER_POLL_MS ?? 3000),
);
const lockMs = Math.max(
  30_000,
  Number(process.env.PARSER_WORKER_LOCK_MS ?? parserTimeoutMs + 60_000),
);
const maxAttempts = Math.max(
  1,
  Number(process.env.PARSER_WORKER_MAX_ATTEMPTS ?? 3),
);
const once = process.argv.includes('--once');

function requireMongoUri(): string {
  if (!MONGODB_URI?.trim()) {
    throw new Error('Missing MONGODB_URI.');
  }
  return MONGODB_URI.trim();
}

const parserPageNamesBySlot = [
  'scoreboard',
  'stats1',
  'stats2',
  'stats3',
] as const;

export function fileNameForSlot(file: ParserJobFile): string {
  const ext = path.extname(file.name) || '.png';
  const pageName =
    parserPageNamesBySlot[file.slot] ?? String(file.slot).padStart(2, '0');
  return `${pageName}${ext}`;
}

function unwrapFindOneAndUpdateResult<T>(
  result: T | { value?: T | null } | null,
): T | null {
  if (result && typeof result === 'object' && 'value' in result) {
    return result.value ?? null;
  }
  return result as T | null;
}

async function claimNextJob(
  collection: Collection<ParserJobDocument>,
): Promise<WithId<ParserJobDocument> | null> {
  const now = new Date();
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

async function markSucceeded(
  collection: Collection<ParserJobDocument>,
  pendingMatches: Collection<Document>,
  job: WithId<ParserJobDocument>,
  result: Record<string, unknown>,
  diagnostics: Record<string, unknown> | null,
) {
  const now = new Date();
  const update = await collection.updateOne(
    { _id: job._id, lockId: job.lockId, status: 'running' },
    {
      $set: {
        status: 'succeeded',
        result,
        diagnostics,
        error: null,
        completedAt: now,
        updatedAt: now,
      },
      $unset: { lockId: '', lockedAt: '', lockExpiresAt: '' },
    },
  );
  if (update.modifiedCount > 0 && job.pendingMatchId) {
    await pendingMatches.updateOne(
      {
        collectionId: job.collectionId,
        pendingMatchId: job.pendingMatchId,
        parserJobId: job._id.toString(),
        status: { $in: ['processing', 'ready_for_review'] },
      },
      { $set: { status: 'ready_for_review', updatedAt: now } },
    );
  }
}

async function markFailed(
  collection: Collection<ParserJobDocument>,
  pendingMatches: Collection<Document>,
  job: WithId<ParserJobDocument>,
  err: unknown,
) {
  const now = new Date();
  const update = await collection.updateOne(
    { _id: job._id, lockId: job.lockId, status: 'running' },
    {
      $set: {
        status: 'failed',
        error: safeParserError(err),
        completedAt: now,
        updatedAt: now,
      },
      $unset: { lockId: '', lockedAt: '', lockExpiresAt: '' },
    },
  );
  if (update.modifiedCount > 0 && job.pendingMatchId) {
    await pendingMatches.updateOne(
      {
        collectionId: job.collectionId,
        pendingMatchId: job.pendingMatchId,
        parserJobId: job._id.toString(),
        status: { $in: ['processing', 'ready_for_review'] },
      },
      { $set: { status: 'awaiting_screenshots', updatedAt: now } },
    );
  }
}

async function downloadFiles(
  bucket: GridFSBucket,
  job: ParserJobDocument,
  imagesDir: string,
) {
  for (const file of job.files.sort((a, b) => a.slot - b.slot)) {
    await pipeline(
      bucket.openDownloadStream(file.fileId),
      createWriteStream(path.join(imagesDir, fileNameForSlot(file))),
    );
  }
}

async function runJob(
  collection: Collection<ParserJobDocument>,
  pendingMatches: Collection<Document>,
  bucket: GridFSBucket,
  job: WithId<ParserJobDocument>,
) {
  const tmpRoot = await mkdtemp(path.join(tmpdir(), 'pickl-parser-job-'));
  const imagesDir = path.join(tmpRoot, 'images');
  const configPath = path.join(tmpRoot, 'config.json');
  const outPath = path.join(tmpRoot, 'out.json');
  const qualityPath = path.join(tmpRoot, 'quality.json');

  try {
    await mkdir(imagesDir, { recursive: true });
    await downloadFiles(bucket, job, imagesDir);
    if (job.config) {
      await writeFile(configPath, JSON.stringify(job.config, null, 2), 'utf-8');
    }
    await runParserCli({
      imagesDir,
      configPath: job.config ? configPath : undefined,
      outPath,
      qualityPath,
      timeoutMs: parserTimeoutMs,
    });
    const output = JSON.parse(await readFile(outPath, 'utf-8')) as Record<
      string,
      unknown
    >;
    const diagnostics = JSON.parse(
      await readFile(qualityPath, 'utf-8'),
    ) as Record<string, unknown>;
    await markSucceeded(collection, pendingMatches, job, output, diagnostics);
    console.info(`[parser-worker] completed job ${job._id.toString()}`);
  } catch (err) {
    await markFailed(collection, pendingMatches, job, err);
    console.error(
      `[parser-worker] failed job ${job._id.toString()}:`,
      err instanceof Error ? err.message : err,
    );
  } finally {
    await rm(tmpRoot, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const client = new MongoClient(requireMongoUri(), {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });
  await client.connect();

  try {
    const db = client.db(MONGODB_DB_NAME);
    const collection = db.collection<ParserJobDocument>(
      MONGODB_PARSE_JOBS_COLLECTION,
    );
    const bucket = new GridFSBucket(db, {
      bucketName: MONGODB_PARSE_JOB_FILES_BUCKET,
    });
    const pendingMatches = db.collection(MONGODB_PENDING_MATCHES_COLLECTION);
    console.info(
      `[parser-worker] watching ${MONGODB_DB_NAME}.${MONGODB_PARSE_JOBS_COLLECTION} once=${once}`,
    );

    while (true) {
      const job = await claimNextJob(collection);
      if (job) {
        await runJob(collection, pendingMatches, bucket, job);
      } else if (once) {
        break;
      } else {
        await sleep(pollMs);
      }
    }
  } finally {
    await client.close();
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(
      '[parser-worker] stopped:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  });
}
