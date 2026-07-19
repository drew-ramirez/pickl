import { env } from '$env/dynamic/private';
import { randomUUID } from 'node:crypto';
import type { Collection, IndexDescription } from 'mongodb';
import type { PendingMatchTeam } from '$lib/domain/pending-match';
import type { VerifiedRiotIdentitySnapshot } from '$lib/domain/inhouse-session';
import { getDatabase } from './client';

export type PendingMatchStatus =
  | 'awaiting_screenshots'
  | 'processing'
  | 'ready_for_review'
  | 'completed'
  | 'dismissed';

export type PendingMatchDocument = {
  pendingMatchId: string;
  draftPublicId: string;
  collectionId: string;
  guildId: string;
  createdBy: string;
  status: PendingMatchStatus;
  teams: [PendingMatchTeam, PendingMatchTeam];
  parserJobId: string | null;
  finalGameSlug: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  verifiedRiotIdentities?: VerifiedRiotIdentitySnapshot[];
  unimportedRiotIds?: string[];
};

export type PendingMatchJson = Omit<
  PendingMatchDocument,
  | 'createdAt'
  | 'updatedAt'
  | 'completedAt'
  | 'verifiedRiotIdentities'
  | 'unimportedRiotIds'
> & {
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

const collectionName = () =>
  env.MONGODB_PENDING_MATCHES_COLLECTION || 'pending_matches';
let indexesPromise: Promise<void> | null = null;

export async function ensurePendingMatchIndexes(): Promise<void> {
  if (!indexesPromise) {
    indexesPromise = getDatabase()
      .then((db) =>
        db.collection<PendingMatchDocument>(collectionName()).createIndexes([
          {
            key: { pendingMatchId: 1 },
            name: 'pending_match_id',
            unique: true,
          },
          {
            key: { draftPublicId: 1 },
            name: 'pending_match_draft',
            unique: true,
          },
          {
            key: { collectionId: 1, status: 1, createdAt: -1 },
            name: 'pending_match_collection_status',
          },
          {
            key: { parserJobId: 1 },
            name: 'pending_match_parser_job',
            partialFilterExpression: { parserJobId: { $type: 'string' } },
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

async function pendingMatches(): Promise<Collection<PendingMatchDocument>> {
  const db = await getDatabase();
  void ensurePendingMatchIndexes().catch((error) =>
    console.warn('[pending-matches] Failed to ensure indexes', error),
  );
  return db.collection<PendingMatchDocument>(collectionName());
}

export function serializePendingMatch(
  pending: PendingMatchDocument,
): PendingMatchJson {
  const {
    verifiedRiotIdentities: _verifiedRiotIdentities,
    unimportedRiotIds: _unimportedRiotIds,
    ...publicPending
  } = pending;
  return {
    ...publicPending,
    createdAt: pending.createdAt.toISOString(),
    updatedAt: pending.updatedAt.toISOString(),
    completedAt: pending.completedAt?.toISOString() ?? null,
  };
}

export async function createPendingMatch(input: {
  draftPublicId: string;
  collectionId: string;
  guildId: string;
  createdBy: string;
  teams: [PendingMatchTeam, PendingMatchTeam];
  verifiedRiotIdentities: VerifiedRiotIdentitySnapshot[];
}): Promise<{ pendingMatch: PendingMatchDocument; created: boolean }> {
  const collection = await pendingMatches();
  const existing = await collection.findOne({
    draftPublicId: input.draftPublicId,
  });
  if (existing) return { pendingMatch: existing, created: false };
  const now = new Date();
  const document: PendingMatchDocument = {
    pendingMatchId: randomUUID(),
    draftPublicId: input.draftPublicId,
    collectionId: input.collectionId,
    guildId: input.guildId,
    createdBy: input.createdBy,
    status: 'awaiting_screenshots',
    teams: structuredClone(input.teams),
    parserJobId: null,
    finalGameSlug: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    verifiedRiotIdentities: structuredClone(input.verifiedRiotIdentities),
    unimportedRiotIds: [],
  };
  try {
    await collection.insertOne(document);
    return { pendingMatch: document, created: true };
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      const duplicate = await collection.findOne({
        draftPublicId: input.draftPublicId,
      });
      if (duplicate) return { pendingMatch: duplicate, created: false };
    }
    throw error;
  }
}

export async function getPendingMatch(
  collectionId: string,
  pendingMatchId: string,
): Promise<PendingMatchDocument | null> {
  return (await pendingMatches()).findOne({ collectionId, pendingMatchId });
}

export async function listActivePendingMatches(
  collectionId: string,
): Promise<PendingMatchDocument[]> {
  return (await pendingMatches())
    .find({
      collectionId,
      status: {
        $in: ['awaiting_screenshots', 'processing', 'ready_for_review'],
      },
    })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function linkPendingMatchParserJob(input: {
  collectionId: string;
  pendingMatchId: string;
  parserJobId: string;
}): Promise<boolean> {
  const result = await (
    await pendingMatches()
  ).updateOne(
    {
      collectionId: input.collectionId,
      pendingMatchId: input.pendingMatchId,
      status: 'awaiting_screenshots',
    },
    {
      $set: {
        parserJobId: input.parserJobId,
        status: 'processing',
        updatedAt: new Date(),
      },
    },
  );
  return result.modifiedCount > 0 || result.matchedCount > 0;
}

export async function setPendingMatchStatusForParserJob(
  parserJobId: string,
  status: 'awaiting_screenshots' | 'ready_for_review',
): Promise<void> {
  await (
    await pendingMatches()
  ).updateOne(
    { parserJobId, status: { $in: ['processing', 'ready_for_review'] } },
    { $set: { status, updatedAt: new Date() } },
  );
}

export async function completePendingMatch(input: {
  collectionId: string;
  pendingMatchId: string;
  finalGameSlug: string;
  unimportedRiotIds?: string[];
}): Promise<PendingMatchDocument | null> {
  const now = new Date();
  return (await pendingMatches()).findOneAndUpdate(
    {
      collectionId: input.collectionId,
      pendingMatchId: input.pendingMatchId,
      status: { $in: ['processing', 'ready_for_review'] },
    },
    {
      $set: {
        status: 'completed',
        finalGameSlug: input.finalGameSlug,
        completedAt: now,
        updatedAt: now,
        unimportedRiotIds: Array.from(
          new Set(
            (input.unimportedRiotIds ?? [])
              .map((riotId) => riotId.trim())
              .filter(Boolean),
          ),
        ),
      },
    },
    { returnDocument: 'after' },
  );
}

export async function dismissPendingMatch(
  collectionId: string,
  pendingMatchId: string,
): Promise<boolean> {
  const result = await (
    await pendingMatches()
  ).updateOne(
    {
      collectionId,
      pendingMatchId,
      status: { $in: ['awaiting_screenshots', 'ready_for_review'] },
    },
    { $set: { status: 'dismissed', updatedAt: new Date() } },
  );
  return result.modifiedCount > 0;
}
