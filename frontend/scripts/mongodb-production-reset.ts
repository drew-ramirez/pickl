import 'dotenv/config';
import {
  MongoClient,
  ServerApiVersion,
  type Db,
  type IndexDescription,
} from 'mongodb';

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
  MONGODB_BRACKET_CONFIGS_COLLECTION = 'bracket_configs',
  MONGODB_BRACKET_RESULTS_COLLECTION = 'bracket_results',
  MONGODB_DRAFTS_COLLECTION = 'draft_boards',
  MONGODB_ADMIN_LOGS_COLLECTION = 'admin_logs',
  MONGODB_PARSE_JOBS_COLLECTION = 'parse_jobs',
  CONFIRM_MONGODB_RESET,
  SEED_TIEWHY_DEFAULTS = '1',
} = process.env;

export const GAMES_ATLAS_SEARCH_INDEX = {
  name: 'games_search',
  type: 'search',
  definition: {
    mappings: {
      dynamic: false,
      fields: {
        collectionId: { type: 'token' },
        scope: { type: 'token' },
        tournamentId: { type: 'token' },
        tournamentStageId: { type: 'token' },
        slug: { type: 'string' },
        leagueName: { type: 'string' },
        tournamentName: { type: 'string' },
        notes: { type: 'string' },
        tags: { type: 'string' },
        meta: {
          type: 'document',
          fields: {
            date: { type: 'string' },
            game_id: { type: 'string' },
            scope: { type: 'string' },
          },
        },
        teams: {
          type: 'document',
          fields: {
            name: { type: 'string' },
            displayName: { type: 'string' },
            shortName: { type: 'string' },
            players: {
              type: 'document',
              fields: {
                summoner: { type: 'string' },
                champion: { type: 'string' },
                identity: {
                  type: 'document',
                  fields: {
                    puuid: { type: 'token' },
                    riotId: { type: 'string' },
                    gameName: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

const collectionNames = {
  games: MONGODB_GAMES_COLLECTION,
  users: MONGODB_USERS_COLLECTION,
  pickemTemplates: MONGODB_PICKEMS_COLLECTION,
  pickemSubmissions: MONGODB_PICKEM_SUBMISSIONS_COLLECTION,
  pickemStandings: MONGODB_PICKEM_STANDINGS_COLLECTION,
  statsSnapshots: MONGODB_STATS_SNAPSHOTS_COLLECTION,
  tournaments: MONGODB_TOURNAMENTS_COLLECTION,
  collections: MONGODB_COLLECTIONS_COLLECTION,
  bracketConfigs: MONGODB_BRACKET_CONFIGS_COLLECTION,
  bracketResults: MONGODB_BRACKET_RESULTS_COLLECTION,
  drafts: MONGODB_DRAFTS_COLLECTION,
  adminLogs: MONGODB_ADMIN_LOGS_COLLECTION,
  parseJobs: MONGODB_PARSE_JOBS_COLLECTION,
};

const appCollections = Array.from(new Set(Object.values(collectionNames)));

const indexesByCollection: Record<string, IndexDescription[]> = {
  [MONGODB_GAMES_COLLECTION]: [
    {
      key: { collectionId: 1, createdAt: -1, _id: -1 },
      name: 'games_collection_created',
    },
    {
      key: {
        collectionId: 1,
        scope: 1,
        tournamentId: 1,
        tournamentStageId: 1,
        createdAt: -1,
        _id: -1,
      },
      name: 'games_collection_scope_tournament_stage_created',
    },
    {
      key: {
        collectionId: 1,
        scope: 1,
        tournamentId: 1,
        'meta.date': -1,
        createdAt: -1,
        _id: -1,
      },
      name: 'games_collection_scope_date',
    },
    {
      key: {
        collectionId: 1,
        tournamentId: 1,
        tournamentStageId: 1,
        createdAt: -1,
        _id: -1,
      },
      name: 'games_collection_tournament_stage_created',
    },
    {
      key: { collectionId: 1, slug: 1 },
      name: 'games_collection_slug',
      unique: true,
    },
    { key: { slug: 1 }, name: 'games_slug' },
    {
      key: { collectionId: 1, 'meta.date': -1, createdAt: -1, _id: -1 },
      name: 'games_collection_meta_date',
    },
  ],
  [MONGODB_USERS_COLLECTION]: [
    { key: { userId: 1 }, name: 'users_user_id', unique: true },
    { key: { collections: 1 }, name: 'users_collections' },
    {
      key: { 'collectionPermissions.$**': 1 },
      name: 'users_collection_permissions',
    },
  ],
  [MONGODB_PICKEMS_COLLECTION]: [
    {
      key: { collectionId: 1, tournamentId: 1 },
      name: 'pickem_templates_collection_tournament',
      unique: true,
    },
    { key: { updatedAt: -1 }, name: 'pickem_templates_updated_at' },
  ],
  [MONGODB_PICKEM_SUBMISSIONS_COLLECTION]: [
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
  ],
  [MONGODB_PICKEM_STANDINGS_COLLECTION]: [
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
  ],
  [MONGODB_STATS_SNAPSHOTS_COLLECTION]: [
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
  ],
  [MONGODB_TOURNAMENTS_COLLECTION]: [
    {
      key: { collectionId: 1, tournamentId: 1 },
      name: 'tournaments_collection_tournament',
      unique: true,
    },
    {
      key: { collectionId: 1, createdAt: -1, name: 1 },
      name: 'tournaments_collection_created',
    },
    { key: { collectionId: 1, slug: 1 }, name: 'tournaments_collection_slug' },
  ],
  [MONGODB_COLLECTIONS_COLLECTION]: [
    {
      key: { collectionId: 1 },
      name: 'collections_collection_id',
      unique: true,
    },
    {
      key: { slug: 1 },
      name: 'collections_slug',
      unique: true,
      partialFilterExpression: { slug: { $type: 'string' } },
    },
    { key: { createdAt: -1, name: 1 }, name: 'collections_created_name' },
  ],
  [MONGODB_BRACKET_CONFIGS_COLLECTION]: [
    {
      key: { collectionId: 1, tournamentId: 1, stageId: 1 },
      name: 'bracket_configs_collection_tournament_stage',
      unique: true,
    },
    {
      key: { collectionId: 1, updatedAt: -1 },
      name: 'bracket_configs_collection_updated',
    },
  ],
  [MONGODB_BRACKET_RESULTS_COLLECTION]: [
    {
      key: { collectionId: 1, tournamentId: 1, stageId: 1 },
      name: 'bracket_results_collection_tournament_stage',
      unique: true,
    },
    {
      key: { collectionId: 1, updatedAt: -1 },
      name: 'bracket_results_collection_updated',
    },
  ],
  [MONGODB_DRAFTS_COLLECTION]: [
    { key: { collectionId: 1 }, name: 'draft_boards_collection', unique: true },
    {
      key: { collectionId: 1, tournamentId: 1, tournamentStageId: 1 },
      name: 'draft_boards_collection_tournament_stage',
    },
  ],
  [MONGODB_ADMIN_LOGS_COLLECTION]: [
    { key: { collectionId: 1, _id: -1 }, name: 'admin_logs_collection_id' },
    { key: { action: 1, _id: -1 }, name: 'admin_logs_action_id' },
    { key: { actorId: 1, _id: -1 }, name: 'admin_logs_actor_id' },
    { key: { resourceType: 1, _id: -1 }, name: 'admin_logs_resource_type_id' },
  ],
  [MONGODB_PARSE_JOBS_COLLECTION]: [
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
  ],
};

function requireConfirmation() {
  const hasFlag = process.argv.includes('--confirm');
  if (!hasFlag || CONFIRM_MONGODB_RESET !== MONGODB_DB_NAME) {
    throw new Error(
      `Refusing reset. Re-run with --confirm and CONFIRM_MONGODB_RESET=${MONGODB_DB_NAME}.`,
    );
  }

  if (
    MONGODB_DB_NAME !== 'pickl' &&
    process.env.ALLOW_NON_PICKL_RESET !== '1'
  ) {
    throw new Error(
      'Refusing reset outside the pickl database without ALLOW_NON_PICKL_RESET=1.',
    );
  }
}

async function dropIfExists(db: Db, name: string) {
  const existing = await db
    .listCollections({ name }, { nameOnly: true })
    .toArray();
  if (!existing.length) return;
  await db.collection(name).drop();
  console.info(`[mongo-reset] dropped ${name}`);
}

async function createWithIndexes(db: Db, name: string) {
  await db.createCollection(name);
  const indexes = indexesByCollection[name] ?? [];
  if (indexes.length) {
    await db.collection(name).createIndexes(indexes);
  }
  console.info(`[mongo-reset] created ${name} (${indexes.length} indexes)`);
}

async function seedDefaultCollection(db: Db) {
  if (SEED_TIEWHY_DEFAULTS === '0') return;

  const now = new Date();
  await db.collection(MONGODB_COLLECTIONS_COLLECTION).insertOne({
    collectionId: 'TiewhyTCS',
    name: 'TiewhyTCS',
    slug: 'tiewhytcs',
    description: 'Default TiewhyTCS production collection.',
    createdAt: now,
    updatedAt: now,
  });
  await db.collection(MONGODB_TOURNAMENTS_COLLECTION).insertOne({
    collectionId: 'TiewhyTCS',
    tournamentId: 'tiewhy-customs-draft-2025',
    name: 'Tiewhy Customs Draft 2025',
    slug: 'tiewhytcs-tiewhy-customs-draft-2025',
    description: null,
    stages: [],
    teams: [],
    createdAt: now,
    updatedAt: now,
  });
  console.info('[mongo-reset] seeded TiewhyTCS collection and tournament');
}

async function main() {
  requireConfirmation();

  if (!MONGODB_URI) {
    throw new Error('Missing MONGODB_URI in environment.');
  }

  const client = new MongoClient(MONGODB_URI, {
    serverApi: ServerApiVersion.v1,
  });
  await client.connect();

  try {
    const db = client.db(MONGODB_DB_NAME);
    console.info(`[mongo-reset] database=${MONGODB_DB_NAME}`);
    console.info(`[mongo-reset] collections=${appCollections.join(', ')}`);

    for (const name of appCollections) {
      await dropIfExists(db, name);
    }

    for (const name of appCollections) {
      await createWithIndexes(db, name);
    }

    await seedDefaultCollection(db);

    if (process.env.CREATE_ATLAS_SEARCH_INDEX === '1') {
      await db
        .collection(MONGODB_GAMES_COLLECTION)
        .createSearchIndex(GAMES_ATLAS_SEARCH_INDEX);
      console.info('[mongo-reset] created Atlas Search index games_search');
    }

    console.info(
      '[mongo-reset] Atlas Search index definition for games_search:',
    );
    console.info(JSON.stringify(GAMES_ATLAS_SEARCH_INDEX, null, 2));
    console.info('[mongo-reset] reset complete');
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(
    '[mongo-reset] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
