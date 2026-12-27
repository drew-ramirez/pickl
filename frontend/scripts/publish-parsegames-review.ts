import 'dotenv/config';
import { Redis } from '@upstash/redis';
import {
  MongoClient,
  ObjectId,
  ServerApiVersion,
  type Document,
} from 'mongodb';
import {
  applyBulkReviewResolutions,
  NO_BAN_RESOLUTION,
  reviewFieldKey,
  type BulkReviewCandidatePayload,
  type BulkReviewResolutions,
  type BulkReviewSlot,
} from '../src/lib/domain/bulk-import-review';

type ReviewDocument = Document & {
  _id: ObjectId;
  collectionId: string;
  batchId: string;
  gameKey: string;
  sourceHash: string;
  status: 'pending_review' | 'completed';
  candidatePayload: BulkReviewCandidatePayload;
  reviewSlots: BulkReviewSlot[];
  savedGameSlug?: string | null;
};

type CliOptions = {
  collectionId: string;
  batchId: string;
  apply: boolean;
  confirmCollection: string | null;
};

function argument(name: string): string | null {
  const prefix = `--${name}=`;
  return (
    process.argv
      .find((value) => value.startsWith(prefix))
      ?.slice(prefix.length) ?? null
  );
}

function options(): CliOptions {
  const collectionId = argument('collection-id') ?? 'TiewhyTCS';
  return {
    collectionId,
    batchId: argument('batch-id') ?? 'parsegames-2026-08-08',
    apply: process.argv.includes('--apply'),
    confirmCollection: argument('confirm-collection'),
  };
}

function teamForSide(payload: BulkReviewCandidatePayload, side: string) {
  const team = payload.teams.find((candidate) => candidate.name === side);
  if (!team) throw new Error(`Candidate payload is missing ${side}.`);
  return team;
}

function buildApprovedPayload(entry: ReviewDocument) {
  if (
    entry.reviewSlots.some((slot) => slot.kind === 'player' && slot.reviewName)
  ) {
    throw new Error(
      `${entry.gameKey}: player names require explicit review; automatic publication is disabled.`,
    );
  }
  const resolutions: BulkReviewResolutions = { bans: {}, players: {} };
  let detectorTopChoiceBans = 0;
  let explicitNoBans = 0;
  let placeholderNames = 0;
  let detectorTopChoicePlayers = 0;

  for (const slot of entry.reviewSlots) {
    const key = reviewFieldKey(slot);
    const team = teamForSide(entry.candidatePayload, slot.side);
    if (slot.kind === 'ban') {
      const topChoice = slot.candidates?.[0]?.displayName?.trim();
      if (topChoice) {
        resolutions.bans[key] = topChoice;
        detectorTopChoiceBans += 1;
      } else {
        resolutions.bans[key] = NO_BAN_RESOLUTION;
        explicitNoBans += 1;
      }
      continue;
    }

    const player = team.players?.[slot.slot];
    if (!player) throw new Error(`${entry.gameKey}: player slot is missing.`);
    const currentName =
      typeof player.summoner === 'string' ? player.summoner.trim() : '';
    let champion =
      typeof player.champion === 'string' ? player.champion.trim() : '';
    if (slot.reviewChampion) {
      champion = slot.candidates?.[0]?.displayName?.trim() ?? '';
      if (!champion) {
        throw new Error(
          `${entry.gameKey}: reviewed player champion has no detector candidate.`,
        );
      }
      detectorTopChoicePlayers += 1;
    }
    if (!currentName) {
      throw new Error(`${entry.gameKey}: reviewed player name is empty.`);
    }
    if (currentName.startsWith('unreviewed-')) placeholderNames += 1;
    resolutions.players[key] = {
      summoner: currentName,
      champion,
    };
  }

  const payload = applyBulkReviewResolutions(
    entry.candidatePayload,
    entry.reviewSlots,
    resolutions,
  );
  payload.collectionId = entry.collectionId;
  payload.bulkImportReview = {
    schemaVersion: 1,
    entryId: entry._id.toString(),
    batchId: entry.batchId,
    gameKey: entry.gameKey,
    sourceHash: entry.sourceHash,
    autoApproved: true,
    approvalPolicy: 'user-approved-9-of-10-analysis',
    correctionCount: entry.reviewSlots.length,
    detectorTopChoiceBans,
    explicitNoBans,
    placeholderNames,
    detectorTopChoicePlayers,
    resolutions,
  };
  payload.importReviewStatus = 'approved';

  validatePayload(payload, entry);
  return {
    payload,
    resolutions,
    detectorTopChoiceBans,
    explicitNoBans,
    placeholderNames,
    detectorTopChoicePlayers,
  };
}

function validatePayload(
  payload: BulkReviewCandidatePayload,
  entry: ReviewDocument,
) {
  if (
    payload.collectionId !== entry.collectionId ||
    typeof payload.slug !== 'string' ||
    !payload.slug.trim() ||
    payload.teams.length !== 2
  ) {
    throw new Error(`${entry.gameKey}: canonical payload shape is invalid.`);
  }
  for (const side of ['Blue Side', 'Red Side']) {
    const team = teamForSide(payload, side);
    if (!Array.isArray(team.players) || team.players.length !== 5) {
      throw new Error(`${entry.gameKey}: ${side} does not have five players.`);
    }
    if (
      team.players.some(
        (player) =>
          typeof player.summoner !== 'string' ||
          !player.summoner.trim() ||
          typeof player.champion !== 'string' ||
          !player.champion.trim() ||
          player.champion === 'UNKNOWN',
      )
    ) {
      throw new Error(`${entry.gameKey}: ${side} has an unresolved player.`);
    }
    if (
      !Array.isArray(team.bans) ||
      team.bans.length !== 5 ||
      team.bans.some(
        (ban) => ban !== null && (typeof ban !== 'string' || !ban.trim()),
      )
    ) {
      throw new Error(`${entry.gameKey}: ${side} bans are invalid.`);
    }
  }
}

async function bumpGamesCache(collectionId: string): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return false;
  const redis = new Redis({ url, token });
  await redis.incr(`cache:version:games:${collectionId.trim().toLowerCase()}`);
  return true;
}

async function main() {
  const cli = options();
  if (cli.apply && cli.confirmCollection !== cli.collectionId) {
    throw new Error(`Apply requires --confirm-collection=${cli.collectionId}.`);
  }
  if (!process.env.MONGODB_URI?.trim()) throw new Error('Missing MONGODB_URI.');

  const client = new MongoClient(process.env.MONGODB_URI.trim(), {
    serverSelectionTimeoutMS: 12_000,
    connectTimeoutMS: 12_000,
    socketTimeoutMS: 60_000,
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true,
    },
  });
  const report: Record<string, unknown> = {
    mode: cli.apply ? 'apply' : 'dry-run',
    collectionId: cli.collectionId,
    batchId: cli.batchId,
  };

  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB_NAME || 'pickl');
    const games = db.collection(
      process.env.MONGODB_GAMES_COLLECTION || 'games',
    );
    const reviews = db.collection<ReviewDocument>(
      process.env.MONGODB_BULK_REVIEW_COLLECTION || 'bulk_import_reviews',
    );
    const pending = await reviews
      .find({
        collectionId: cli.collectionId,
        batchId: cli.batchId,
        status: 'pending_review',
      })
      .sort({ gameKey: 1 })
      .toArray();
    const plans = pending.map((entry) => ({
      entry,
      approved: buildApprovedPayload(entry),
    }));
    const slugs = plans.map(({ approved }) => String(approved.payload.slug));
    if (new Set(slugs).size !== slugs.length) {
      throw new Error('Approved batch contains duplicate game slugs.');
    }
    const existing = await games
      .find(
        { collectionId: cli.collectionId, slug: { $in: slugs } },
        { projection: { slug: 1, bulkImportReview: 1 } },
      )
      .toArray();
    if (existing.length) {
      throw new Error(
        `Insert-only guard found ${existing.length} existing target game(s).`,
      );
    }

    const totals = plans.reduce(
      (value, plan) => ({
        detectorTopChoiceBans:
          value.detectorTopChoiceBans + plan.approved.detectorTopChoiceBans,
        explicitNoBans: value.explicitNoBans + plan.approved.explicitNoBans,
        placeholderNames:
          value.placeholderNames + plan.approved.placeholderNames,
        detectorTopChoicePlayers:
          value.detectorTopChoicePlayers +
          plan.approved.detectorTopChoicePlayers,
      }),
      {
        detectorTopChoiceBans: 0,
        explicitNoBans: 0,
        placeholderNames: 0,
        detectorTopChoicePlayers: 0,
      },
    );
    report.plan = { games: plans.length, ...totals };

    if (cli.apply) {
      const now = new Date();
      const inserted: string[] = [];
      for (const { entry, approved } of plans) {
        const session = client.startSession();
        let insertedId: string | null = null;
        try {
          await session.withTransaction(async () => {
            const insert = await games.insertOne(
              {
                ...approved.payload,
                createdAt: now,
                updatedAt: now,
              },
              { session },
            );
            const completion = await reviews.updateOne(
              {
                _id: entry._id,
                collectionId: cli.collectionId,
                sourceHash: entry.sourceHash,
                status: 'pending_review',
              },
              {
                $set: {
                  status: 'completed',
                  savedGameSlug: approved.payload.slug,
                  completedAt: now,
                  updatedAt: now,
                },
              },
              { session },
            );
            if (completion.modifiedCount !== 1) {
              throw new Error(`${entry.gameKey}: review completion raced.`);
            }
            insertedId = insert.insertedId.toString();
          });
          if (!insertedId) {
            throw new Error(`${entry.gameKey}: transaction did not commit.`);
          }
          inserted.push(insertedId);
        } finally {
          await session.endSession();
        }
      }
      const cacheBumped = await bumpGamesCache(cli.collectionId);
      await db
        .collection(process.env.MONGODB_ADMIN_LOGS_COLLECTION || 'admin_logs')
        .insertOne({
          action: 'bulk_import_matches',
          actorId: 'system:approved-parsegames-import',
          actorName: 'Approved parsegames import',
          collectionId: cli.collectionId,
          resourceType: 'game-batch',
          resourceId: cli.batchId,
          meta: {
            insertedGames: inserted.length,
            ...totals,
            approvalPolicy: 'user-approved-9-of-10-analysis',
          },
          ip: null,
          userAgent: null,
          createdAt: new Date(),
        });
      report.applied = { insertedGames: inserted.length, cacheBumped };
    }

    const [gameCounts, reviewCounts, [integrity], duplicateSlugs] =
      await Promise.all([
        games
          .aggregate([
            { $match: { collectionId: cli.collectionId } },
            {
              $group: {
                _id: '$scope',
                games: { $sum: 1 },
              },
            },
          ])
          .toArray(),
        reviews
          .aggregate([
            {
              $match: {
                collectionId: cli.collectionId,
                batchId: cli.batchId,
              },
            },
            { $group: { _id: '$status', entries: { $sum: 1 } } },
          ])
          .toArray(),
        games
          .aggregate([
            { $match: { collectionId: cli.collectionId } },
            {
              $project: {
                teamCount: {
                  $cond: [{ $isArray: '$teams' }, { $size: '$teams' }, -1],
                },
                playerCount: {
                  $reduce: {
                    input: { $cond: [{ $isArray: '$teams' }, '$teams', []] },
                    initialValue: 0,
                    in: {
                      $add: [
                        '$$value',
                        {
                          $cond: [
                            { $isArray: '$$this.players' },
                            { $size: '$$this.players' },
                            0,
                          ],
                        },
                      ],
                    },
                  },
                },
                bansValid: {
                  $allElementsTrue: {
                    $map: {
                      input: { $cond: [{ $isArray: '$teams' }, '$teams', []] },
                      as: 'team',
                      in: {
                        $and: [
                          { $isArray: '$$team.bans' },
                          {
                            $eq: [
                              {
                                $size: {
                                  $cond: [
                                    { $isArray: '$$team.bans' },
                                    '$$team.bans',
                                    [],
                                  ],
                                },
                              },
                              5,
                            ],
                          },
                        ],
                      },
                    },
                  },
                },
                unknownChampions: {
                  $reduce: {
                    input: { $cond: [{ $isArray: '$teams' }, '$teams', []] },
                    initialValue: 0,
                    in: {
                      $add: [
                        '$$value',
                        {
                          $size: {
                            $filter: {
                              input: {
                                $cond: [
                                  { $isArray: '$$this.players' },
                                  '$$this.players',
                                  [],
                                ],
                              },
                              as: 'player',
                              cond: {
                                $or: [
                                  { $eq: ['$$player.champion', 'UNKNOWN'] },
                                  {
                                    $eq: [
                                      { $ifNull: ['$$player.champion', ''] },
                                      '',
                                    ],
                                  },
                                ],
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
                placeholderNames: {
                  $reduce: {
                    input: { $cond: [{ $isArray: '$teams' }, '$teams', []] },
                    initialValue: 0,
                    in: {
                      $add: [
                        '$$value',
                        {
                          $size: {
                            $filter: {
                              input: {
                                $cond: [
                                  { $isArray: '$$this.players' },
                                  '$$this.players',
                                  [],
                                ],
                              },
                              as: 'player',
                              cond: {
                                $regexMatch: {
                                  input: { $ifNull: ['$$player.summoner', ''] },
                                  regex: '^unreviewed-',
                                },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
                fromBatch: {
                  $eq: ['$bulkImportReview.batchId', cli.batchId],
                },
              },
            },
            {
              $group: {
                _id: null,
                totalGames: { $sum: 1 },
                invalidShapeGames: {
                  $sum: {
                    $cond: [
                      {
                        $or: [
                          { $ne: ['$teamCount', 2] },
                          { $ne: ['$playerCount', 10] },
                          { $not: ['$bansValid'] },
                          { $gt: ['$unknownChampions', 0] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                unknownChampions: { $sum: '$unknownChampions' },
                placeholderNames: { $sum: '$placeholderNames' },
                batchGames: { $sum: { $cond: ['$fromBatch', 1, 0] } },
              },
            },
          ])
          .toArray(),
        games
          .aggregate([
            { $match: { collectionId: cli.collectionId } },
            { $group: { _id: '$slug', count: { $sum: 1 } } },
            { $match: { count: { $gt: 1 } } },
            { $count: 'duplicateSlugs' },
          ])
          .toArray(),
      ]);
    report.database = {
      gameCounts,
      reviewCounts,
      integrity: {
        ...integrity,
        duplicateSlugs: duplicateSlugs[0]?.duplicateSlugs ?? 0,
      },
    };
  } finally {
    await client.close();
  }
  console.info(JSON.stringify(report, null, 2));
}

await main();
