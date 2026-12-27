import { randomUUID } from 'node:crypto';
import type {
  TournamentMatchView,
  TournamentStatus,
  TournamentTeam,
} from '$lib/domain/riot-tournament';
import { getDatabase } from './client';

export type RiotTournamentMatch = {
  id: string;
  collectionId: string;
  createdBy: string;
  requestId: string;
  requestHash: string;
  providerKey: string;
  mode: 'stub' | 'live';
  status: TournamentStatus;
  teams: TournamentTeam[];
  code: string | null;
  metadata: string;
  message: string | null;
  gameSlug: string | null;
  createdAt: Date;
  updatedAt: Date;
  nextAttemptAt: Date;
  lockUntil: Date;
  lockId: string | null;
  attempts: number;
};
let indexes: Promise<unknown> | null = null;
async function collections() {
  const db = await getDatabase();
  const matches = db.collection<RiotTournamentMatch>('riot_tournament_matches');
  const providers = db.collection<{ key: string; providerId: number }>(
    'riot_tournament_providers',
  );
  indexes ??= Promise.all([
    matches.createIndexes([
      { key: { id: 1 }, unique: true },
      { key: { collectionId: 1, requestId: 1 }, unique: true },
      { key: { collectionId: 1, createdAt: -1 } },
      { key: { mode: 1, status: 1, nextAttemptAt: 1, lockUntil: 1 } },
      {
        key: { code: 1 },
        unique: true,
        partialFilterExpression: { mode: 'live', code: { $type: 'string' } },
      },
    ]),
    providers.createIndex({ key: 1 }, { unique: true }),
  ]).catch((error) => {
    indexes = null;
    throw error;
  });
  await indexes;
  return { matches, providers };
}

export async function getRiotProvider(key: string) {
  return (await collections()).providers.findOne({ key });
}
export async function saveRiotProvider(key: string, providerId: number) {
  const { providers } = await collections();
  try {
    await providers.updateOne(
      { key },
      { $setOnInsert: { key, providerId } },
      { upsert: true },
    );
  } catch (error) {
    // Two first-time drafts can register concurrently; use the provider that won the unique-key race.
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  return (await providers.findOne({ key }))!.providerId;
}
export async function reserveRiotMatch(
  input: Pick<
    RiotTournamentMatch,
    | 'collectionId'
    | 'createdBy'
    | 'requestId'
    | 'requestHash'
    | 'mode'
    | 'providerKey'
  >,
) {
  const { matches } = await collections();
  const existing = await matches.findOne({
    collectionId: input.collectionId,
    requestId: input.requestId,
  });
  if (existing) return { created: false, match: existing };
  const now = new Date();
  const match: RiotTournamentMatch = {
    ...input,
    id: randomUUID(),
    metadata: randomUUID(),
    status: 'creating',
    teams: [],
    code: null,
    message: null,
    gameSlug: null,
    createdAt: now,
    updatedAt: now,
    nextAttemptAt: now,
    lockUntil: new Date(now.getTime() + 5 * 60_000),
    lockId: null,
    attempts: 0,
  };
  try {
    await matches.insertOne(match);
    return { created: true, match };
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const winner = await matches.findOne({
      collectionId: input.collectionId,
      requestId: input.requestId,
    });
    if (!winner) throw error;
    return { created: false, match: winner };
  }
}
export async function updateRiotMatch(
  id: string,
  collectionId: string,
  update: Partial<RiotTournamentMatch>,
  lockId?: string,
) {
  return (await collections()).matches.findOneAndUpdate(
    { id, collectionId, ...(lockId ? { lockId } : {}) },
    { $set: { ...update, updatedAt: new Date() } },
    { returnDocument: 'after' },
  );
}
export async function listRiotMatches(collectionId: string) {
  const { matches } = await collections();
  // A crashed code-creation request cannot be safely replayed against Riot.
  await matches.updateMany(
    { collectionId, status: 'creating', lockUntil: { $lt: new Date() } },
    {
      $set: {
        status: 'failed',
        message: 'Code creation was interrupted. Generate a new code.',
        updatedAt: new Date(),
      },
    },
  );
  return matches
    .find({ collectionId })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();
}
export async function wakeRiotMatch(code: string, metadata: string) {
  // Callbacks are hints only. The processor verifies the result with Riot before saving anything.
  return (await collections()).matches.updateOne(
    // Never let repeated callbacks bypass a Retry-After delay on a retrying job.
    { code, metadata, mode: 'live', status: 'waiting' },
    { $min: { nextAttemptAt: new Date() } },
  );
}
export async function claimRiotMatch() {
  const now = new Date();
  return (await collections()).matches.findOneAndUpdate(
    {
      mode: 'live',
      status: { $in: ['waiting', 'retrying', 'processing'] },
      nextAttemptAt: { $lte: now },
      lockUntil: { $lte: now },
    },
    {
      $set: {
        status: 'processing',
        lockId: randomUUID(),
        lockUntil: new Date(now.getTime() + 5 * 60_000),
        updatedAt: now,
      },
      $inc: { attempts: 1 },
    },
    { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
  );
}
export async function retryRiotMatch(collectionId: string, id: string) {
  return (await collections()).matches.findOneAndUpdate(
    {
      collectionId,
      id,
      mode: 'live',
      status: 'failed',
      code: { $type: 'string' },
    },
    {
      $set: {
        status: 'retrying',
        nextAttemptAt: new Date(),
        lockUntil: new Date(0),
        lockId: null,
        message: null,
        attempts: 0,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after' },
  );
}
export function riotMatchView(match: RiotTournamentMatch): TournamentMatchView {
  return {
    id: match.id,
    code: match.code,
    mode: match.mode,
    status: match.status,
    message: match.message,
    gameSlug: match.gameSlug,
    teams: match.teams.map((t) => t.name),
    createdAt: match.createdAt.toISOString(),
  };
}
