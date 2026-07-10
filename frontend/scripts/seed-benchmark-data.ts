import 'dotenv/config';
import { readFile } from 'fs/promises';
import path from 'path';
import { Redis } from '@upstash/redis';
import { MongoClient, ServerApiVersion, type Document } from 'mongodb';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_GAMES_COLLECTION = 'games',
  MONGODB_USERS_COLLECTION = 'users',
  MONGODB_PICKEMS_COLLECTION = 'pickem_templates',
  MONGODB_PICKEM_SUBMISSIONS_COLLECTION = 'pickem_submissions',
  MONGODB_PICKEM_STANDINGS_COLLECTION = 'pickem_standings',
  MONGODB_STATS_SNAPSHOTS_COLLECTION = 'stats_snapshots',
  MONGODB_TOURNAMENTS_COLLECTION = 'tournaments',
  MONGODB_COLLECTIONS_COLLECTION = 'collections',
  CONFIRM_MONGODB_SEED,
} = process.env;

const BENCHMARK_TAG = 'benchmark-seed';
const DEFAULT_COLLECTION_ID = 'TiewhyTCS';
const DEFAULT_TOURNAMENT_ID = 'tiewhy-customs-draft-2025';
const CACHE_PREFIX = 'cache';

type Fixture = {
  meta?: Record<string, unknown>;
  teams?: Document[];
  players?: Document[];
};

type CacheDomain = 'collection' | 'games' | 'pickems' | 'stats';

const fixtureFiles = [
  'tcs-fraudboners-game1.json',
  'tcs-fraudboners-game2.json',
  'tcs-fraudboners-game3.json',
  'Game1.json',
];

function getSeedCount(): number {
  const parsed = Number(process.env.BENCH_SEED_COUNT ?? '48');
  if (!Number.isFinite(parsed)) return 48;
  return Math.max(1, Math.min(1_000, Math.trunc(parsed)));
}

function requireConfirmation() {
  const hasFlag = process.argv.includes('--confirm');
  if (!hasFlag || CONFIRM_MONGODB_SEED !== MONGODB_DB_NAME) {
    throw new Error(
      `Refusing seed. Re-run with --confirm and CONFIRM_MONGODB_SEED=${MONGODB_DB_NAME}.`,
    );
  }

  if (MONGODB_DB_NAME !== 'pickl' && process.env.ALLOW_NON_PICKL_SEED !== '1') {
    throw new Error(
      'Refusing seed outside the pickl database without ALLOW_NON_PICKL_SEED=1.',
    );
  }
}

function normalizeCachePart(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) return 'all';
  const normalized = String(value).trim().toLowerCase();
  if (!normalized.length) return 'all';
  return encodeURIComponent(normalized).replace(/%/g, '~').toLowerCase();
}

function redisKey(
  ...parts: Array<string | number | boolean | null | undefined>
): string {
  return parts
    .filter((part) => part !== null && part !== undefined)
    .map((part) => String(part))
    .join(':');
}

function createVersionKey(
  domain: CacheDomain,
  ...scopeParts: Array<string | number | boolean | null | undefined>
): string {
  return redisKey(
    CACHE_PREFIX,
    'version',
    domain,
    ...scopeParts.map(normalizeCachePart),
  );
}

async function bumpCacheVersions(collectionId: string, tournamentId: string) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!redisUrl || !redisToken) {
    console.info(
      '[mongo-seed] skipped Redis version bump; Upstash env is not configured',
    );
    return;
  }

  const redis = new Redis({ url: redisUrl, token: redisToken });
  const normalizedCollectionId = normalizeCachePart(collectionId);
  await Promise.all([
    redis.incr(createVersionKey('collection', normalizedCollectionId)),
    redis.incr(createVersionKey('games', normalizedCollectionId)),
    redis.incr(
      createVersionKey('pickems', normalizedCollectionId, tournamentId),
    ),
    redis.incr(createVersionKey('stats', normalizedCollectionId)),
  ]);
  console.info(
    '[mongo-seed] bumped Redis cache versions for seeded collection',
  );
}

function cloneDocument<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function loadFixtures(): Promise<
  Array<{ name: string; fixture: Fixture }>
> {
  const fixtureDir = path.resolve(
    process.cwd(),
    '..',
    'lol-screenshot-parser',
    'out',
  );
  const fixtures: Array<{ name: string; fixture: Fixture }> = [];

  for (const fileName of fixtureFiles) {
    const raw = await readFile(path.join(fixtureDir, fileName), 'utf-8');
    fixtures.push({
      name: path.parse(fileName).name,
      fixture: JSON.parse(raw) as Fixture,
    });
  }

  return fixtures;
}

function dayString(index: number): string {
  return new Date(Date.UTC(2025, 10, 1 + index)).toISOString().slice(0, 10);
}

function createdAtFor(index: number): Date {
  return new Date(Date.UTC(2026, 0, 20, 18, 0, 0) - index * 60 * 60 * 1000);
}

function stageFor(index: number): string {
  return ['draft-groups', 'upper-bracket', 'semifinals', 'finals'][index % 4];
}

function enhanceTeams(teams: Document[], index: number): Document[] {
  return teams.map((team, teamIndex) => {
    const copy = cloneDocument(team);
    const side = teamIndex === 0 ? 'blue' : 'red';
    const baseName =
      typeof copy.name === 'string' && copy.name.trim()
        ? copy.name
        : `${side} side`;
    copy.side = side;
    copy.displayName = `${baseName} Benchmark ${String(index + 1).padStart(2, '0')}`;
    copy.shortName = teamIndex === 0 ? `B${index + 1}` : `R${index + 1}`;

    if (Array.isArray(copy.players)) {
      copy.players = copy.players.map((player: Document) => ({
        ...cloneDocument(player),
        team: copy.name ?? baseName,
      }));
    }

    return copy;
  });
}

function buildGames(
  collectionId: string,
  tournamentId: string,
  count: number,
  fixtures: Awaited<ReturnType<typeof loadFixtures>>,
) {
  const now = new Date();
  const docs: Document[] = [];

  for (let index = 0; index < count; index += 1) {
    const source = fixtures[index % fixtures.length];
    const fixture = source.fixture;
    const scope = index % 2 === 0 ? 'pickup' : 'tournament';
    const date = dayString(index);
    const createdAt = createdAtFor(index);
    const stage = stageFor(index);
    const slug = `benchmark-final-${String(index + 1).padStart(2, '0')}-${source.name}`;

    docs.push({
      slug,
      collectionId,
      scope,
      leagueName: 'TiewhyTCS Customs',
      tags: [BENCHMARK_TAG, 'final', 'benchmark', scope, stage],
      notes: `Benchmark seeded final fixture ${index + 1} from ${source.name}.`,
      meta: {
        ...cloneDocument(fixture.meta ?? {}),
        date,
        game_id: `bench-${String(index + 1).padStart(3, '0')}`,
        scope,
      },
      teams: enhanceTeams(cloneDocument(fixture.teams ?? []), index),
      players: Array.isArray(fixture.players)
        ? cloneDocument(fixture.players)
        : undefined,
      sources: [
        {
          type: 'manual',
          reference: `lol-screenshot-parser/out/${source.name}.json`,
          importedAt: now.toISOString(),
          notes: 'Benchmark seed',
        },
      ],
      ...(scope === 'tournament'
        ? {
            tournamentId,
            tournamentName: 'Tiewhy Customs Draft 2025',
            tournamentStageId: stage,
          }
        : {}),
      createdAt,
      updatedAt: now,
    });
  }

  return docs;
}

function buildPickemRows(collectionId: string, tournamentId: string) {
  const now = new Date();
  const submissions: Document[] = [];
  const standings: Document[] = [];
  const users: Document[] = [];

  for (let index = 0; index < 12; index += 1) {
    const userId = `bench-user-${String(index + 1).padStart(2, '0')}`;
    const username = `bench-user-${String(index + 1).padStart(2, '0')}`;
    const displayName = `Benchmark User ${String(index + 1).padStart(2, '0')}`;
    const lastUpdatedAt = new Date(now.getTime() - index * 60_000);
    const crystalPoints = 20 + ((11 - index) % 5) * 5;
    const stagePoints = 50 + (11 - index) * 3;
    const totalPoints = crystalPoints + stagePoints;
    const answers = [
      {
        questionId: 'champion-most-picked',
        answerIds: ['Samira'],
        pointsAwarded: crystalPoints,
        updatedAt: lastUpdatedAt.toISOString(),
      },
      {
        questionId: 'player-highest-kda',
        answerIds: ['tiewhy'],
        pointsAwarded: 0,
        updatedAt: lastUpdatedAt.toISOString(),
      },
    ];
    const submission = {
      tournamentId,
      crystalBall: {
        version: 1,
        lastUpdatedAt: lastUpdatedAt.toISOString(),
        answers,
      },
      stages: [],
      knockouts: {
        picks: [],
        lastUpdatedAt: lastUpdatedAt.toISOString(),
      },
    };

    users.push({
      userId,
      username,
      globalName: displayName,
      discriminator: null,
      avatar: null,
      collections: [collectionId],
      collectionPermissions: {},
      createdAt: now,
      updatedAt: now,
    });

    submissions.push({
      collectionId,
      tournamentId,
      userId,
      submission,
      userSnapshot: {
        username,
        displayName,
        discriminator: null,
        avatar: null,
      },
      createdAt: now,
      updatedAt: lastUpdatedAt,
    });

    standings.push({
      collectionId,
      tournamentId,
      userId,
      username,
      displayName,
      discriminator: null,
      avatar: null,
      totalPoints,
      crystalPoints,
      stagePoints,
      answersSubmitted: answers.length,
      stagePicksSubmitted: 0,
      lastUpdatedAt,
      createdAt: now,
      updatedAt: lastUpdatedAt,
    });
  }

  return { users, submissions, standings };
}

async function upsertCollectionMetadata(
  db: ReturnType<MongoClient['db']>,
  collectionId: string,
  tournamentId: string,
) {
  const now = new Date();
  await db.collection(MONGODB_COLLECTIONS_COLLECTION).updateOne(
    { collectionId },
    {
      $set: {
        name: 'TiewhyTCS',
        slug: 'tiewhytcs',
        description: 'Default TiewhyTCS production collection.',
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  await db.collection(MONGODB_TOURNAMENTS_COLLECTION).updateOne(
    { collectionId, tournamentId },
    {
      $set: {
        name: 'Tiewhy Customs Draft 2025',
        slug: 'tiewhytcs-tiewhy-customs-draft-2025',
        description: null,
        stages: [
          { stageId: 'draft-groups', name: 'Draft Groups' },
          { stageId: 'upper-bracket', name: 'Upper Bracket' },
          { stageId: 'semifinals', name: 'Semifinals' },
          { stageId: 'finals', name: 'Finals' },
        ],
        updatedAt: now,
      },
      $setOnInsert: { teams: [], createdAt: now },
    },
    { upsert: true },
  );
  await db.collection(MONGODB_PICKEMS_COLLECTION).updateOne(
    { collectionId, tournamentId },
    {
      $set: {
        revision: 1,
        autoCloseAt: null,
        crystalBall: {
          title: 'Crystal Ball',
          description: 'Benchmark seed predictions.',
          sections: [],
        },
        stages: [],
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
}

async function main() {
  requireConfirmation();

  if (!MONGODB_URI) {
    throw new Error('Missing MONGODB_URI in environment.');
  }

  const collectionId =
    process.env.BENCH_COLLECTION_ID?.trim() || DEFAULT_COLLECTION_ID;
  const tournamentId =
    process.env.BENCH_TOURNAMENT_ID?.trim() || DEFAULT_TOURNAMENT_ID;
  const seedCount = getSeedCount();
  const fixtures = await loadFixtures();
  const games = buildGames(collectionId, tournamentId, seedCount, fixtures);
  const pickems = buildPickemRows(collectionId, tournamentId);
  const client = new MongoClient(MONGODB_URI, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });

  await client.connect();

  try {
    const db = client.db(MONGODB_DB_NAME);
    await upsertCollectionMetadata(db, collectionId, tournamentId);

    const seededGameDelete = await db
      .collection(MONGODB_GAMES_COLLECTION)
      .deleteMany({
        collectionId,
        tags: BENCHMARK_TAG,
      });
    await db
      .collection(MONGODB_GAMES_COLLECTION)
      .insertMany(games, { ordered: true });

    const benchmarkUserIds = pickems.users.map((user) => user.userId);
    await Promise.all([
      db
        .collection(MONGODB_USERS_COLLECTION)
        .deleteMany({ userId: { $in: benchmarkUserIds } }),
      db.collection(MONGODB_PICKEM_SUBMISSIONS_COLLECTION).deleteMany({
        collectionId,
        tournamentId,
        userId: { $in: benchmarkUserIds },
      }),
      db.collection(MONGODB_PICKEM_STANDINGS_COLLECTION).deleteMany({
        collectionId,
        tournamentId,
        userId: { $in: benchmarkUserIds },
      }),
      db
        .collection(MONGODB_STATS_SNAPSHOTS_COLLECTION)
        .deleteMany({ collectionId: normalizeCachePart(collectionId) }),
    ]);
    await Promise.all([
      db
        .collection(MONGODB_USERS_COLLECTION)
        .insertMany(pickems.users, { ordered: true }),
      db
        .collection(MONGODB_PICKEM_SUBMISSIONS_COLLECTION)
        .insertMany(pickems.submissions, { ordered: true }),
      db
        .collection(MONGODB_PICKEM_STANDINGS_COLLECTION)
        .insertMany(pickems.standings, { ordered: true }),
    ]);
    await bumpCacheVersions(collectionId, tournamentId);

    console.info(
      `[mongo-seed] deleted ${seededGameDelete.deletedCount} prior benchmark games and inserted ${games.length} games`,
    );
    console.info(
      `[mongo-seed] inserted ${pickems.users.length} users, ${pickems.submissions.length} pickem submissions, and ${pickems.standings.length} standings`,
    );
    console.info(
      `[mongo-seed] database=${MONGODB_DB_NAME} collectionId=${collectionId}`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(
    '[mongo-seed] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
