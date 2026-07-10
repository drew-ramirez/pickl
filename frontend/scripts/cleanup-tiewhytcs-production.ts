import 'dotenv/config';
import { Redis } from '@upstash/redis';
import {
  MongoClient,
  ServerApiVersion,
  type Document,
  type Filter,
} from 'mongodb';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = 'pickl',
  MONGODB_GAMES_COLLECTION = 'games',
  MONGODB_USERS_COLLECTION = 'users',
  MONGODB_PICKEM_SUBMISSIONS_COLLECTION = 'pickem_submissions',
  MONGODB_PICKEM_STANDINGS_COLLECTION = 'pickem_standings',
  MONGODB_STATS_SNAPSHOTS_COLLECTION = 'stats_snapshots',
  MONGODB_COLLECTIONS_COLLECTION = 'collections',
  CONFIRM_TIEWHY_CLEANUP,
} = process.env;

const DEFAULT_COLLECTION_ID = 'TiewhyTCS';
const DEFAULT_TOURNAMENT_ID = 'tiewhy-customs-draft-2025';
const DEFAULT_DISPLAY_NAME = "Tiewhy Custom'rs";
const DEFAULT_SLUG = 'tiewhy-customrs';
const BENCHMARK_GAME_TAGS = ['benchmark-seed', 'v3-benchmark-seed'];
const BENCHMARK_USER_ID_PATTERN = /^(v3-)?bench-user-\d{2}$/;
const CACHE_PREFIX = 'cache';

function normalizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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
  domain: string,
  ...scopeParts: Array<string | number | boolean | null | undefined>
): string {
  return redisKey(
    CACHE_PREFIX,
    'version',
    domain,
    ...scopeParts.map(normalizeCachePart),
  );
}

function getOptions() {
  const collectionId =
    process.env.TIEWHY_CLEANUP_COLLECTION_ID?.trim() || DEFAULT_COLLECTION_ID;
  const tournamentId =
    process.env.TIEWHY_CLEANUP_TOURNAMENT_ID?.trim() || DEFAULT_TOURNAMENT_ID;
  const displayName =
    process.env.TIEWHY_COLLECTION_DISPLAY_NAME?.trim() || DEFAULT_DISPLAY_NAME;
  const slug = normalizeSegment(
    process.env.TIEWHY_COLLECTION_SLUG?.trim() || DEFAULT_SLUG,
  );
  const confirm = process.argv.includes('--confirm');

  if (!MONGODB_URI?.trim()) {
    throw new Error('Missing MONGODB_URI in environment.');
  }
  if (!slug) {
    throw new Error('Collection slug cannot be empty.');
  }
  if (confirm && CONFIRM_TIEWHY_CLEANUP !== collectionId) {
    throw new Error(
      `Refusing cleanup. Re-run with --confirm and CONFIRM_TIEWHY_CLEANUP=${collectionId}.`,
    );
  }

  return {
    confirm,
    uri: MONGODB_URI.trim(),
    collectionId,
    tournamentId,
    displayName,
    slug,
  };
}

async function bumpCacheVersions(collectionId: string, tournamentId: string) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!redisUrl || !redisToken) {
    console.info(
      '[tiewhy-cleanup] skipped Redis version bump; Upstash env is not configured',
    );
    return;
  }

  const normalizedCollectionId = normalizeCachePart(collectionId);
  const redis = new Redis({ url: redisUrl, token: redisToken });
  await Promise.all([
    redis.incr(createVersionKey('collection', normalizedCollectionId)),
    redis.incr(createVersionKey('games', normalizedCollectionId)),
    redis.incr(
      createVersionKey('pickems', normalizedCollectionId, tournamentId),
    ),
    redis.incr(createVersionKey('stats', normalizedCollectionId)),
  ]);
  console.info('[tiewhy-cleanup] bumped Redis cache versions');
}

async function countByFilter(
  db: ReturnType<MongoClient['db']>,
  collectionName: string,
  filter: Filter<Document>,
) {
  return db.collection(collectionName).countDocuments(filter);
}

async function main() {
  const options = getOptions();
  const client = new MongoClient(options.uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });

  await client.connect();

  try {
    const db = client.db(MONGODB_DB_NAME);
    const now = new Date();
    const benchmarkGamesFilter: Filter<Document> = {
      collectionId: options.collectionId,
      $or: [
        { tags: { $in: BENCHMARK_GAME_TAGS } },
        { slug: { $regex: /^(v3-)?benchmark-final-/ } },
        { 'meta.game_id': { $regex: /^(?:v3-)?bench-\d+$/ } },
        { notes: { $regex: /benchmark seeded final fixture/i } },
        { 'sources.notes': { $in: ['Benchmark seed', 'V3 benchmark seed'] } },
      ],
    };
    const benchmarkUsersFilter: Filter<Document> = {
      userId: BENCHMARK_USER_ID_PATTERN,
    };
    const benchmarkPickemFilter: Filter<Document> = {
      collectionId: options.collectionId,
      tournamentId: options.tournamentId,
      userId: BENCHMARK_USER_ID_PATTERN,
    };
    const statsSnapshotsFilter: Filter<Document> = {
      collectionId: {
        $in: [options.collectionId, normalizeCachePart(options.collectionId)],
      },
    };

    const [
      totalGames,
      benchmarkGames,
      benchmarkUsers,
      pickemSubmissions,
      pickemStandings,
      statsSnapshots,
    ] = await Promise.all([
      countByFilter(db, MONGODB_GAMES_COLLECTION, {
        collectionId: options.collectionId,
      }),
      countByFilter(db, MONGODB_GAMES_COLLECTION, benchmarkGamesFilter),
      countByFilter(db, MONGODB_USERS_COLLECTION, benchmarkUsersFilter),
      countByFilter(
        db,
        MONGODB_PICKEM_SUBMISSIONS_COLLECTION,
        benchmarkPickemFilter,
      ),
      countByFilter(
        db,
        MONGODB_PICKEM_STANDINGS_COLLECTION,
        benchmarkPickemFilter,
      ),
      countByFilter(
        db,
        MONGODB_STATS_SNAPSHOTS_COLLECTION,
        statsSnapshotsFilter,
      ),
    ]);

    const collectionBefore = await db
      .collection(MONGODB_COLLECTIONS_COLLECTION)
      .findOne(
        { collectionId: options.collectionId },
        { projection: { _id: 0 } },
      );

    console.info(`[tiewhy-cleanup] database=${MONGODB_DB_NAME}`);
    console.info(`[tiewhy-cleanup] collectionId=${options.collectionId}`);
    console.info(`[tiewhy-cleanup] target name=${options.displayName}`);
    console.info(`[tiewhy-cleanup] target slug=${options.slug}`);
    console.info(`[tiewhy-cleanup] total games=${totalGames}`);
    console.info(`[tiewhy-cleanup] benchmark games=${benchmarkGames}`);
    console.info(`[tiewhy-cleanup] benchmark users=${benchmarkUsers}`);
    console.info(
      `[tiewhy-cleanup] benchmark pickem submissions=${pickemSubmissions}`,
    );
    console.info(
      `[tiewhy-cleanup] benchmark pickem standings=${pickemStandings}`,
    );
    console.info(`[tiewhy-cleanup] stats snapshots=${statsSnapshots}`);
    console.info(
      `[tiewhy-cleanup] collection before=${JSON.stringify(collectionBefore)}`,
    );

    if (!options.confirm) {
      console.info('[tiewhy-cleanup] dry run only; no writes performed');
      return;
    }

    const [
      deletedGames,
      deletedUsers,
      deletedSubmissions,
      deletedStandings,
      deletedSnapshots,
    ] = await Promise.all([
      db.collection(MONGODB_GAMES_COLLECTION).deleteMany(benchmarkGamesFilter),
      db.collection(MONGODB_USERS_COLLECTION).deleteMany(benchmarkUsersFilter),
      db
        .collection(MONGODB_PICKEM_SUBMISSIONS_COLLECTION)
        .deleteMany(benchmarkPickemFilter),
      db
        .collection(MONGODB_PICKEM_STANDINGS_COLLECTION)
        .deleteMany(benchmarkPickemFilter),
      db
        .collection(MONGODB_STATS_SNAPSHOTS_COLLECTION)
        .deleteMany(statsSnapshotsFilter),
    ]);

    await db.collection(MONGODB_COLLECTIONS_COLLECTION).updateOne(
      { collectionId: options.collectionId },
      {
        $set: {
          name: options.displayName,
          slug: options.slug,
          description:
            "Inhouse and tournament collection for Tiewhy Custom'rs.",
          updatedAt: now,
        },
        $setOnInsert: {
          collectionId: options.collectionId,
          createdAt: now,
        },
      },
      { upsert: true },
    );

    await bumpCacheVersions(options.collectionId, options.tournamentId);

    console.info(`[tiewhy-cleanup] deleted games=${deletedGames.deletedCount}`);
    console.info(`[tiewhy-cleanup] deleted users=${deletedUsers.deletedCount}`);
    console.info(
      `[tiewhy-cleanup] deleted pickem submissions=${deletedSubmissions.deletedCount}`,
    );
    console.info(
      `[tiewhy-cleanup] deleted pickem standings=${deletedStandings.deletedCount}`,
    );
    console.info(
      `[tiewhy-cleanup] deleted stats snapshots=${deletedSnapshots.deletedCount}`,
    );
    console.info('[tiewhy-cleanup] cleanup complete');
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(
    '[tiewhy-cleanup] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
