import 'dotenv/config';
import { readFile } from 'fs/promises';
import path from 'path';
import { MongoClient, ServerApiVersion, type Db, type Document } from 'mongodb';

const LEGACY_BENCH_DB_NAME = 'pickl_legacy_bench';

const {
  MONGODB_URI,
  MONGODB_DB_NAME = LEGACY_BENCH_DB_NAME,
  MONGODB_GAMES_COLLECTION = 'games',
  MONGODB_USERS_COLLECTION = 'users',
  MONGODB_PICKEMS_COLLECTION = 'pickem_templates',
  MONGODB_STATS_SNAPSHOTS_COLLECTION = 'stats_snapshots',
  MONGODB_TOURNAMENTS_COLLECTION = 'tournaments',
  MONGODB_COLLECTIONS_COLLECTION = 'collections',
  CONFIRM_MONGODB_LEGACY_BENCH,
} = process.env;

const BENCHMARK_TAG = 'legacy-benchmark-seed';
const DEFAULT_COLLECTION_ID = 'TiewhyBench48';
const DEFAULT_TOURNAMENT_ID = 'tiewhy-bench-2025';

type Fixture = {
  meta?: Record<string, unknown>;
  teams?: Document[];
  players?: Document[];
};

const fixtureFiles = [
  'tcs-fraudboners-game1.json',
  'tcs-fraudboners-game2.json',
  'tcs-fraudboners-game3.json',
  'Game1.json',
];

const benchmarkCollections = Array.from(
  new Set([
    MONGODB_GAMES_COLLECTION,
    MONGODB_USERS_COLLECTION,
    MONGODB_PICKEMS_COLLECTION,
    MONGODB_STATS_SNAPSHOTS_COLLECTION,
    MONGODB_TOURNAMENTS_COLLECTION,
    MONGODB_COLLECTIONS_COLLECTION,
  ]),
);

function getSeedCount(): number {
  const parsed = Number(process.env.BENCH_SEED_COUNT ?? '48');
  if (!Number.isFinite(parsed)) return 48;
  return Math.max(1, Math.min(1_000, Math.trunc(parsed)));
}

function requireConfirmation() {
  const hasFlag = process.argv.includes('--confirm');
  if (!hasFlag || CONFIRM_MONGODB_LEGACY_BENCH !== LEGACY_BENCH_DB_NAME) {
    throw new Error(
      `Refusing seed. Re-run with --confirm and CONFIRM_MONGODB_LEGACY_BENCH=${LEGACY_BENCH_DB_NAME}.`,
    );
  }

  if (MONGODB_DB_NAME !== LEGACY_BENCH_DB_NAME) {
    throw new Error(
      `Refusing to seed "${MONGODB_DB_NAME}". Expected ${LEGACY_BENCH_DB_NAME}.`,
    );
  }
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
    copy.displayName = `${baseName} Legacy ${String(index + 1).padStart(2, '0')}`;
    copy.shortName = teamIndex === 0 ? `LB${index + 1}` : `LR${index + 1}`;

    if (Array.isArray(copy.players)) {
      copy.players = copy.players.map((player: Document) => ({
        ...cloneDocument(player),
        team: copy.name ?? baseName,
      }));
    }

    return copy;
  });
}

function buildLegacyScopeFields(
  scope: 'pickup' | 'tournament',
  tournamentId: string,
  stage: string,
  index: number,
) {
  if (scope === 'tournament') {
    return {
      scope: 'tournament',
      tournamentId,
      tournamentName: 'Tiewhy Benchmark 2025',
      tournamentStageId: stage,
    };
  }

  const variant = index % 3;
  if (variant === 0) {
    return {
      scope: 'pickup',
      tournamentId: null,
      tournamentName: null,
      tournamentStageId: null,
    };
  }
  if (variant === 1) {
    return {
      scope: null,
      tournamentId: null,
      tournamentName: null,
      tournamentStageId: null,
    };
  }
  return {};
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
    const slug = `legacy-benchmark-final-${String(index + 1).padStart(2, '0')}-${source.name}`;
    const legacyScopeFields = buildLegacyScopeFields(
      scope,
      tournamentId,
      stage,
      index,
    );

    docs.push({
      slug,
      leagueId: collectionId,
      leagueName: 'TiewhyTCS Customs',
      collectionIds: [collectionId],
      tags: [BENCHMARK_TAG, 'final', 'benchmark', scope, stage],
      notes: `Legacy benchmark seeded final fixture ${index + 1} from ${source.name}.`,
      meta: {
        ...cloneDocument(fixture.meta ?? {}),
        date,
        game_id: `legacy-bench-${String(index + 1).padStart(3, '0')}`,
        ...(scope === 'tournament' ? { scope: 'tournament' } : {}),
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
          notes: 'Legacy benchmark seed',
        },
      ],
      ...legacyScopeFields,
      createdAt,
      updatedAt: now,
    });
  }

  return docs;
}

function buildPickemUsers(collectionId: string, tournamentId: string) {
  const now = new Date();
  const users: Document[] = [];

  for (let index = 0; index < 12; index += 1) {
    const userId = `legacy-bench-user-${String(index + 1).padStart(2, '0')}`;
    const username = `legacy-bench-user-${String(index + 1).padStart(2, '0')}`;
    const displayName = `Legacy Benchmark User ${String(index + 1).padStart(2, '0')}`;
    const lastUpdatedAt = new Date(
      now.getTime() - index * 60_000,
    ).toISOString();
    const crystalPoints = 20 + ((11 - index) % 5) * 5;
    const stagePoints = 50 + (11 - index) * 3;

    users.push({
      userId,
      username,
      globalName: displayName,
      discriminator: null,
      avatar: null,
      collections: [collectionId],
      collectionPermissions: {},
      pickems: [
        {
          collectionId,
          tournaments: [
            {
              tournamentId,
              crystalBall: {
                version: 1,
                lastUpdatedAt,
                answers: [
                  {
                    questionId: 'champion-most-picked',
                    answerIds: ['Samira'],
                    pointsAwarded: crystalPoints,
                    updatedAt: lastUpdatedAt,
                  },
                  {
                    questionId: 'player-highest-kda',
                    answerIds: ['tiewhy'],
                    pointsAwarded: 0,
                    updatedAt: lastUpdatedAt,
                  },
                ],
              },
              stages: [
                {
                  stageId: 'draft-groups',
                  picks: [
                    {
                      bucketId: 'group-winners',
                      slotId: 'winner-1',
                      selectionIds: ['legacy-blue'],
                      pointsAwarded: stagePoints,
                      updatedAt: lastUpdatedAt,
                    },
                  ],
                  lastUpdatedAt,
                },
              ],
              knockouts: {
                stageId: 'finals',
                picks: [],
                lastUpdatedAt,
              },
            },
          ],
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
  }

  return users;
}

function buildPickemTemplate(
  collectionId: string,
  tournamentId: string,
): Document {
  const now = new Date();
  return {
    collectionId,
    tournamentId,
    revision: 1,
    autoCloseAt: null,
    crystalBall: {
      title: 'Crystal Ball',
      description: 'Benchmark seed predictions.',
      sections: [
        {
          sectionId: 'champions',
          title: 'Champions',
          description: 'Champion-focused benchmark predictions.',
          questions: [
            {
              questionId: 'champion-most-picked',
              category: 'champions',
              prompt: 'Which champion will be picked the most?',
              points: 50,
              answerFormat: 'single-choice',
              minSelections: 1,
              maxSelections: 1,
              allowCustomAnswer: false,
              metadata: { picker: 'champion' },
            },
          ],
        },
        {
          sectionId: 'players',
          title: 'Players',
          description: 'Player-focused benchmark predictions.',
          questions: [
            {
              questionId: 'player-highest-kda',
              category: 'players',
              prompt: 'Which player will have the highest KDA?',
              points: 50,
              answerFormat: 'single-choice',
              minSelections: 1,
              maxSelections: 1,
              allowCustomAnswer: false,
              metadata: { picker: 'player' },
            },
          ],
        },
      ],
    },
    stages: [
      {
        stageId: 'draft-groups',
        name: 'Draft Groups',
        format: 'custom',
        pointsAvailable: 50,
        buckets: [
          {
            bucketId: 'group-winners',
            title: 'Group Winners',
            maxEntries: 1,
            slots: [{ slotId: 'winner-1', label: 'Winner 1' }],
          },
        ],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

async function seedCollectionMetadata(
  db: Db,
  collectionId: string,
  tournamentId: string,
  pickemTemplate: Document,
) {
  const now = new Date();
  await db.collection(MONGODB_COLLECTIONS_COLLECTION).insertOne({
    collectionId,
    name: 'Tiewhy Bench 48',
    slug: 'tiewhybench48',
    description: 'Legacy Mongo benchmark collection.',
    createdAt: now,
    updatedAt: now,
  });
  await db.collection(MONGODB_TOURNAMENTS_COLLECTION).insertOne({
    collectionId,
    tournamentId,
    name: 'Tiewhy Benchmark 2025',
    slug: 'tiewhybench48-tiewhy-bench-2025',
    description: null,
    stages: [
      {
        stageId: 'draft-groups',
        name: 'Draft Groups',
        format: 'custom',
        order: 0,
      },
      {
        stageId: 'upper-bracket',
        name: 'Upper Bracket',
        format: 'single-elim',
        order: 1,
      },
      {
        stageId: 'semifinals',
        name: 'Semifinals',
        format: 'single-elim',
        order: 2,
      },
      { stageId: 'finals', name: 'Finals', format: 'single-elim', order: 3 },
    ],
    teams: [
      { id: 'legacy-blue', name: 'Legacy Blue', players: [] },
      { id: 'legacy-red', name: 'Legacy Red', players: [] },
    ],
    createdAt: now,
    updatedAt: now,
  });
  await db.collection(MONGODB_PICKEMS_COLLECTION).insertOne(pickemTemplate);
}

async function dropIfExists(db: Db, name: string) {
  const existing = await db
    .listCollections({ name }, { nameOnly: true })
    .toArray();
  if (!existing.length) return;
  await db.collection(name).drop();
  console.info(`[mongo-legacy-seed] dropped ${name}`);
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
  const users = buildPickemUsers(collectionId, tournamentId);
  const pickemTemplate = buildPickemTemplate(collectionId, tournamentId);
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
    console.info(`[mongo-legacy-seed] database=${MONGODB_DB_NAME}`);

    for (const name of benchmarkCollections) {
      await dropIfExists(db, name);
    }

    for (const name of benchmarkCollections) {
      await db.createCollection(name);
      console.info(
        `[mongo-legacy-seed] created ${name} with only the default _id index`,
      );
    }

    await seedCollectionMetadata(
      db,
      collectionId,
      tournamentId,
      pickemTemplate,
    );
    await db
      .collection(MONGODB_GAMES_COLLECTION)
      .insertMany(games, { ordered: true });
    await db
      .collection(MONGODB_USERS_COLLECTION)
      .insertMany(users, { ordered: true });

    console.info(
      `[mongo-legacy-seed] inserted ${games.length} legacy-shaped games`,
    );
    console.info(
      `[mongo-legacy-seed] inserted ${users.length} users with embedded pickems`,
    );
    console.info(
      `[mongo-legacy-seed] collectionId=${collectionId} tournamentId=${tournamentId}`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(
    '[mongo-legacy-seed] failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
