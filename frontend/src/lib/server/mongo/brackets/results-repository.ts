import { env } from '$env/dynamic/private';
import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import { bumpCacheDomainVersionLater } from '../../cache';

export interface BracketResultMatch {
  matchId: string;
  a: number;
  b: number;
  teamAName?: string;
  teamBName?: string;
}

export interface BracketResultDocument extends Document {
  collectionId: string;
  tournamentId: string;
  stageId: string | null;
  matches: BracketResultMatch[];
  updatedAt: Date;
}

export interface BracketResultSummary {
  collectionId: string;
  tournamentId: string;
  stageId: string | null;
  matches: BracketResultMatch[];
  updatedAt: Date;
}

export type BracketResultInput = Array<{
  matchId: string;
  a?: number | null;
  b?: number | null;
  teamAName?: string | null;
  teamBName?: string | null;
}>;

function getCollectionName(): string {
  return env.MONGODB_BRACKET_RESULTS_COLLECTION || 'bracket_results';
}

const BRACKET_RESULT_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, tournamentId: 1, stageId: 1 },
    name: 'bracket_results_collection_tournament_stage',
    unique: true,
  },
  {
    key: { collectionId: 1, updatedAt: -1 },
    name: 'bracket_results_collection_updated',
  },
];

let bracketResultIndexesPromise: Promise<void> | null = null;

export async function ensureBracketResultIndexes(): Promise<void> {
  if (!bracketResultIndexesPromise) {
    bracketResultIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<BracketResultDocument>(getCollectionName())
          .createIndexes(BRACKET_RESULT_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        bracketResultIndexesPromise = null;
        throw error;
      });
  }

  return bracketResultIndexesPromise;
}

function scheduleBracketResultIndexes(): void {
  void ensureBracketResultIndexes().catch((error) => {
    console.warn(
      '[bracket-results-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getResultsCollection(): Promise<
  Collection<BracketResultDocument>
> {
  const db = await getDatabase();
  scheduleBracketResultIndexes();
  return db.collection<BracketResultDocument>(getCollectionName());
}

function normalizeStageId(stageId?: string | null): string | null {
  if (typeof stageId !== 'string') return null;
  const trimmed = stageId.trim();
  return trimmed.length ? trimmed : null;
}

function clampScore(value: number | null | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function normalizeMatches(matches: BracketResultInput): BracketResultMatch[] {
  const normalized: BracketResultMatch[] = [];
  const seen = new Set<string>();

  for (const entry of matches) {
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.matchId !== 'string' || !entry.matchId.trim().length)
      continue;

    const matchId = entry.matchId.trim();
    if (seen.has(matchId)) continue;
    seen.add(matchId);

    const a = clampScore(entry.a);
    const b = clampScore(entry.b);

    const teamAName =
      typeof entry.teamAName === 'string' && entry.teamAName.trim().length
        ? entry.teamAName.trim()
        : undefined;

    const teamBName =
      typeof entry.teamBName === 'string' && entry.teamBName.trim().length
        ? entry.teamBName.trim()
        : undefined;

    normalized.push({
      matchId,
      a,
      b,
      ...(teamAName ? { teamAName } : {}),
      ...(teamBName ? { teamBName } : {}),
    });
  }

  return normalized;
}

function withoutMongoId(
  document: WithId<BracketResultDocument>,
): BracketResultSummary {
  const { _id, ...rest } = document;
  return rest;
}

export async function getBracketResults(
  collectionId: string,
  tournamentId: string,
  stageId?: string | null,
): Promise<BracketResultSummary | null> {
  const collection = await getResultsCollection();
  const document = await collection.findOne({
    collectionId,
    tournamentId,
    stageId: normalizeStageId(stageId),
  });
  return document ? withoutMongoId(document) : null;
}

export async function saveBracketResults(
  collectionId: string,
  tournamentId: string,
  stageId: string | null | undefined,
  matches: BracketResultInput,
): Promise<BracketResultSummary | null> {
  const normalizedMatches = normalizeMatches(matches);
  const collection = await getResultsCollection();
  const normalizedStage = normalizeStageId(stageId);
  const filter = { collectionId, tournamentId, stageId: normalizedStage };
  const now = new Date();

  await collection.updateOne(
    filter,
    {
      $set: {
        collectionId,
        tournamentId,
        stageId: normalizedStage,
        matches: normalizedMatches,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  bumpCacheDomainVersionLater('bracket', [
    collectionId.trim().toLowerCase(),
    tournamentId.trim().toLowerCase(),
    normalizedStage ?? 'all',
  ]);
  bumpCacheDomainVersionLater('bracket', [
    collectionId.trim().toLowerCase(),
    tournamentId.trim().toLowerCase(),
  ]);

  const document = await collection.findOne(filter);
  return document ? withoutMongoId(document) : null;
}
