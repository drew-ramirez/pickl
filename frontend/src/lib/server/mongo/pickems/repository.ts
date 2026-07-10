import { env } from '$env/dynamic/private';
import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from '../client';
import { bumpCacheDomainVersionLater } from '../../cache';
import { getUserById, type UserDocument } from '../users/identity-repository';
import { mergePickems, normalizeUserPickems } from './normalization';
import type {
  PickEmTemplateDocument,
  SaveUserPickemsInput,
  UserCrystalBallAnswer,
  UserPickems,
  UserTournamentPickems,
} from '$lib/types/pickems';

export interface PickEmTemplateMongoDocument
  extends Document,
    PickEmTemplateDocument {
  templateId?: string;
}

function getCollectionName(): string {
  return env.MONGODB_PICKEMS_COLLECTION || 'pickem_templates';
}

function getSubmissionsCollectionName(): string {
  return env.MONGODB_PICKEM_SUBMISSIONS_COLLECTION || 'pickem_submissions';
}

function getStandingsCollectionName(): string {
  return env.MONGODB_PICKEM_STANDINGS_COLLECTION || 'pickem_standings';
}

const PICKEM_TEMPLATE_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, tournamentId: 1 },
    name: 'pickem_templates_collection_tournament',
    unique: true,
  },
  { key: { updatedAt: -1 }, name: 'pickem_templates_updated_at' },
];

const PICKEM_SUBMISSION_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, tournamentId: 1, userId: 1 },
    name: 'pickem_submissions_collection_tournament_user',
    unique: true,
  },
  {
    key: { collectionId: 1, tournamentId: 1, updatedAt: -1 },
    name: 'pickem_submissions_collection_tournament_updated',
  },
  {
    key: { userId: 1, updatedAt: -1 },
    name: 'pickem_submissions_user_updated',
  },
];

const PICKEM_STANDING_INDEXES: IndexDescription[] = [
  {
    key: { collectionId: 1, tournamentId: 1, userId: 1 },
    name: 'pickem_standings_collection_tournament_user',
    unique: true,
  },
  {
    key: {
      collectionId: 1,
      tournamentId: 1,
      totalPoints: -1,
      crystalPoints: -1,
      lastUpdatedAt: 1,
      userId: 1,
    },
    name: 'pickem_standings_collection_tournament_score',
  },
];

let pickemTemplateIndexesPromise: Promise<void> | null = null;
let pickemIndexesPromise: Promise<void> | null = null;

export async function ensurePickemTemplateIndexes(): Promise<void> {
  if (!pickemTemplateIndexesPromise) {
    pickemTemplateIndexesPromise = getDatabase()
      .then((db) =>
        db
          .collection<PickEmTemplateMongoDocument>(getCollectionName())
          .createIndexes(PICKEM_TEMPLATE_INDEXES),
      )
      .then(() => undefined)
      .catch((error) => {
        pickemTemplateIndexesPromise = null;
        throw error;
      });
  }

  return pickemTemplateIndexesPromise;
}

function schedulePickemTemplateIndexes(): void {
  void ensurePickemTemplateIndexes().catch((error) => {
    console.warn(
      '[pickems-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

export interface PickemSubmissionDocument extends Document {
  collectionId: string;
  tournamentId: string;
  userId: string;
  submission: UserTournamentPickems;
  userSnapshot: {
    username: string;
    displayName: string;
    discriminator?: string | null;
    avatar?: string | null;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PickemStanding {
  userId: string;
  username: string;
  displayName: string;
  discriminator?: string | null;
  avatar?: string | null;
  totalPoints: number;
  liveTotalPoints?: number;
  crystalPoints: number;
  liveCrystalPoints?: number;
  stagePoints: number;
  answersSubmitted: number;
  stagePicksSubmitted: number;
  lastUpdatedAt: string | null;
  crystalBallAnswers?: UserCrystalBallAnswer[];
}

interface PickemStandingDocument
  extends Document,
    Omit<PickemStanding, 'lastUpdatedAt'> {
  collectionId: string;
  tournamentId: string;
  lastUpdatedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

async function getPickemTemplatesCollection(): Promise<
  Collection<PickEmTemplateMongoDocument>
> {
  const db = await getDatabase();
  schedulePickemTemplateIndexes();
  return db.collection<PickEmTemplateMongoDocument>(getCollectionName());
}

async function ensurePickemIndexes(): Promise<void> {
  if (!pickemIndexesPromise) {
    pickemIndexesPromise = getDatabase()
      .then(async (db) => {
        await Promise.all([
          db
            .collection<PickemSubmissionDocument>(
              getSubmissionsCollectionName(),
            )
            .createIndexes(PICKEM_SUBMISSION_INDEXES),
          db
            .collection<PickemStandingDocument>(getStandingsCollectionName())
            .createIndexes(PICKEM_STANDING_INDEXES),
        ]);
      })
      .catch((error) => {
        pickemIndexesPromise = null;
        throw error;
      });
  }

  return pickemIndexesPromise;
}

function schedulePickemIndexes(): void {
  void ensurePickemIndexes().catch((error) => {
    console.warn(
      '[pickems-repository] Failed to ensure MongoDB indexes',
      error,
    );
  });
}

async function getPickemSubmissionsCollection(): Promise<
  Collection<PickemSubmissionDocument>
> {
  const db = await getDatabase();
  schedulePickemIndexes();
  return db.collection<PickemSubmissionDocument>(
    getSubmissionsCollectionName(),
  );
}

async function getPickemStandingsCollection(): Promise<
  Collection<PickemStandingDocument>
> {
  const db = await getDatabase();
  schedulePickemIndexes();
  return db.collection<PickemStandingDocument>(getStandingsCollectionName());
}

export async function getPickEmTemplate(
  collectionId: string,
  tournamentId: string,
): Promise<PickEmTemplateDocument | null> {
  const collection = await getPickemTemplatesCollection();
  const document = await collection.findOne({ collectionId, tournamentId });
  if (!document) return null;
  const { _id, ...rest } = document;
  return rest;
}

export async function upsertPickEmTemplate(
  template: PickEmTemplateDocument,
): Promise<PickEmTemplateDocument> {
  const collection = await getPickemTemplatesCollection();
  const now = new Date();
  const { createdAt: _omitCreatedAt, ...templateWithoutCreatedAt } = template;

  const result = await collection.findOneAndUpdate(
    {
      collectionId: template.collectionId,
      tournamentId: template.tournamentId,
    },
    {
      $set: {
        ...templateWithoutCreatedAt,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    {
      upsert: true,
      returnDocument: 'after',
    },
  );

  if (result?.value) {
    const { _id, ...rest } =
      result.value as WithId<PickEmTemplateMongoDocument>;
    bumpCacheDomainVersionLater('pickems', [
      template.collectionId.trim().toLowerCase(),
      template.tournamentId.trim().toLowerCase(),
    ]);
    return rest;
  }

  bumpCacheDomainVersionLater('pickems', [
    template.collectionId.trim().toLowerCase(),
    template.tournamentId.trim().toLowerCase(),
  ]);

  return {
    ...template,
    createdAt: template.createdAt ?? now,
    updatedAt: now,
  };
}

function normalizeScopeIds(collectionId: string, tournamentId: string) {
  const normalizedCollection = collectionId.trim();
  const normalizedTournament = tournamentId.trim();
  return {
    collectionId: normalizedCollection,
    tournamentId: normalizedTournament,
    valid: Boolean(normalizedCollection.length && normalizedTournament.length),
  };
}

function extractUserTournamentPickems(
  pickems: UserPickems,
  collectionId: string,
  tournamentId: string,
): UserTournamentPickems | null {
  const collectionEntry = pickems.find(
    (entry) => entry.collectionId === collectionId,
  );
  return (
    collectionEntry?.tournaments.find(
      (entry) => entry.tournamentId === tournamentId,
    ) ?? null
  );
}

function buildSubmissionBase(
  document: PickemSubmissionDocument | null,
): UserPickems {
  if (!document?.submission) return [];
  return [
    {
      collectionId: document.collectionId,
      tournaments: [document.submission],
    },
  ];
}

function displayNameForUser(user: UserDocument): string {
  return user.globalName ?? user.username;
}

function buildStanding(
  user: UserDocument,
  collectionId: string,
  tournamentId: string,
  submission: UserTournamentPickems,
): Omit<PickemStandingDocument, keyof Document> {
  const crystalAnswers = submission.crystalBall?.answers ?? [];
  const crystalPoints = crystalAnswers.reduce(
    (sum, answer) => sum + (answer.pointsAwarded ?? 0),
    0,
  );
  const stageRecords = submission.stages ?? [];
  const stagePoints = stageRecords.reduce(
    (stageSum, stage) =>
      stageSum +
      (stage.picks ?? []).reduce(
        (pickSum, pick) => pickSum + (pick.pointsAwarded ?? 0),
        0,
      ),
    0,
  );
  const knockoutPicks = submission.knockouts?.picks ?? [];
  const knockoutPoints = knockoutPicks.reduce(
    (sum, pick) => sum + (pick.pointsAwarded ?? 0),
    0,
  );

  const timestamps: number[] = [];
  if (typeof submission.crystalBall?.lastUpdatedAt === 'string') {
    const parsed = Date.parse(submission.crystalBall.lastUpdatedAt);
    if (Number.isFinite(parsed)) timestamps.push(parsed);
  }
  for (const stage of stageRecords) {
    if (typeof stage.lastUpdatedAt === 'string') {
      const parsed = Date.parse(stage.lastUpdatedAt);
      if (Number.isFinite(parsed)) timestamps.push(parsed);
    }
  }
  if (typeof submission.knockouts?.lastUpdatedAt === 'string') {
    const parsed = Date.parse(submission.knockouts.lastUpdatedAt);
    if (Number.isFinite(parsed)) timestamps.push(parsed);
  }

  const lastUpdatedAt = timestamps.length
    ? new Date(Math.max(...timestamps))
    : null;
  const nonCrystalPoints = stagePoints + knockoutPoints;

  return {
    collectionId,
    tournamentId,
    userId: user.userId,
    username: user.username,
    displayName: displayNameForUser(user),
    discriminator: user.discriminator ?? null,
    avatar: user.avatar ?? null,
    totalPoints: crystalPoints + nonCrystalPoints,
    crystalPoints,
    stagePoints: nonCrystalPoints,
    answersSubmitted: crystalAnswers.length,
    stagePicksSubmitted:
      stageRecords.reduce(
        (count, stage) => count + (stage.picks?.length ?? 0),
        0,
      ) + knockoutPicks.length,
    lastUpdatedAt,
  };
}

function toPublicStanding(
  document: WithId<PickemStandingDocument>,
  answersByUser?: Map<string, UserCrystalBallAnswer[]>,
): PickemStanding {
  const includeAnswers = Boolean(answersByUser);
  const answers = answersByUser?.get(document.userId) ?? [];
  return {
    userId: document.userId,
    username: document.username,
    displayName: document.displayName,
    discriminator: document.discriminator ?? null,
    avatar: document.avatar ?? null,
    totalPoints: document.totalPoints,
    crystalPoints: document.crystalPoints,
    stagePoints: document.stagePoints,
    answersSubmitted: document.answersSubmitted,
    stagePicksSubmitted: document.stagePicksSubmitted,
    lastUpdatedAt: document.lastUpdatedAt
      ? document.lastUpdatedAt.toISOString()
      : null,
    ...(includeAnswers ? { crystalBallAnswers: answers } : {}),
  };
}

export async function getUserTournamentPickems(
  collectionId: string,
  tournamentId: string,
  userId: string,
): Promise<UserTournamentPickems | null> {
  const ids = normalizeScopeIds(collectionId, tournamentId);
  const normalizedUserId = userId.trim();
  if (!ids.valid || !normalizedUserId.length) return null;

  const collection = await getPickemSubmissionsCollection();
  const document = await collection.findOne({
    collectionId: ids.collectionId,
    tournamentId: ids.tournamentId,
    userId: normalizedUserId,
  });

  return document?.submission ?? null;
}

export async function saveUserPickems(
  userId: string,
  payload: SaveUserPickemsInput,
): Promise<UserPickems> {
  const ids = normalizeScopeIds(payload.collectionId, payload.tournamentId);
  const normalizedUserId = userId.trim();
  if (!ids.valid || !normalizedUserId.length) return [];

  const user = await getUserById(normalizedUserId);
  if (!user) {
    throw new Error(
      `[pickems] Cannot save pickems for unknown user "${normalizedUserId}".`,
    );
  }

  const submissions = await getPickemSubmissionsCollection();
  const standings = await getPickemStandingsCollection();
  const now = new Date();
  const timestamp = now.toISOString();

  const existing = await submissions.findOne({
    collectionId: ids.collectionId,
    tournamentId: ids.tournamentId,
    userId: normalizedUserId,
  });
  const basePickems = normalizeUserPickems(buildSubmissionBase(existing)) ?? [];
  const mergedPickems = mergePickems(
    basePickems,
    {
      ...payload,
      collectionId: ids.collectionId,
      tournamentId: ids.tournamentId,
    },
    timestamp,
  );
  const submission = extractUserTournamentPickems(
    mergedPickems,
    ids.collectionId,
    ids.tournamentId,
  );

  if (!submission) return mergedPickems;

  await submissions.updateOne(
    {
      collectionId: ids.collectionId,
      tournamentId: ids.tournamentId,
      userId: normalizedUserId,
    },
    {
      $set: {
        collectionId: ids.collectionId,
        tournamentId: ids.tournamentId,
        userId: normalizedUserId,
        submission,
        userSnapshot: {
          username: user.username,
          displayName: displayNameForUser(user),
          discriminator: user.discriminator ?? null,
          avatar: user.avatar ?? null,
        },
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const standing = buildStanding(
    user,
    ids.collectionId,
    ids.tournamentId,
    submission,
  );
  await standings.updateOne(
    {
      collectionId: ids.collectionId,
      tournamentId: ids.tournamentId,
      userId: normalizedUserId,
    },
    {
      $set: {
        ...standing,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true },
  );

  bumpCacheDomainVersionLater('pickems', [
    ids.collectionId.trim().toLowerCase(),
    ids.tournamentId.trim().toLowerCase(),
  ]);

  return mergedPickems;
}

export async function listPickemStandings(
  collectionId: string,
  tournamentId: string,
  options?: { includeAnswers?: boolean },
): Promise<PickemStanding[]> {
  const ids = normalizeScopeIds(collectionId, tournamentId);
  if (!ids.valid) return [];

  const standingsCollection = await getPickemStandingsCollection();
  const standings = await standingsCollection
    .find({
      collectionId: ids.collectionId,
      tournamentId: ids.tournamentId,
    })
    .sort({
      totalPoints: -1,
      crystalPoints: -1,
      lastUpdatedAt: 1,
      userId: 1,
    })
    .toArray();

  if (!options?.includeAnswers || !standings.length) {
    return standings.map((standing) => toPublicStanding(standing));
  }

  const submissionsCollection = await getPickemSubmissionsCollection();
  const submissions = await submissionsCollection
    .find(
      {
        collectionId: ids.collectionId,
        tournamentId: ids.tournamentId,
        userId: { $in: standings.map((standing) => standing.userId) },
      },
      {
        projection: {
          userId: 1,
          'submission.crystalBall.answers': 1,
        },
      },
    )
    .toArray();
  const answersByUser = new Map(
    submissions.map((submission) => [
      submission.userId,
      submission.submission?.crystalBall?.answers ?? [],
    ]),
  );

  return standings.map((standing) => toPublicStanding(standing, answersByUser));
}
