import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  GridFSBucket,
  MongoClient,
  ServerApiVersion,
  type Document,
} from 'mongodb';

type JsonRecord = Record<string, any>;

type CliOptions = {
  manifest: string;
  sourceRoot: string;
  batchId: string;
  collectionId: string;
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
  const manifest = argument('manifest');
  const sourceRoot = argument('source-root');
  const batchId = argument('batch-id') ?? 'parsegames-2026-08-08';
  const collectionId = argument('collection-id') ?? 'TiewhyTCS';
  if (!manifest || !sourceRoot) {
    throw new Error(
      'Usage: npm run mongo:import-parsegames-review -- --manifest=<path> --source-root=<path> [--batch-id=<id>] [--collection-id=<id>] [--apply --confirm-collection=<id>]',
    );
  }
  return {
    manifest: path.resolve(manifest),
    sourceRoot: path.resolve(sourceRoot),
    batchId,
    collectionId,
    apply: process.argv.includes('--apply'),
    confirmCollection: argument('confirm-collection'),
  };
}

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function imageInfo(
  buffer: Buffer,
  fileName: string,
): {
  type: string;
  width: number | null;
  height: number | null;
} {
  if (
    buffer.length >= 24 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return {
      type: 'image/png',
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (
        [
          0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd,
          0xce, 0xcf,
        ].includes(marker)
      ) {
        return {
          type: 'image/jpeg',
          height: buffer.readUInt16BE(offset + 5),
          width: buffer.readUInt16BE(offset + 7),
        };
      }
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) break;
      offset += length + 2;
    }
    return { type: 'image/jpeg', width: null, height: null };
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { type: 'image/webp', width: null, height: null };
  }
  throw new Error(`Unsupported scoreboard image: ${fileName}`);
}

function candidateList(match: JsonRecord | null | undefined) {
  return Array.isArray(match?.candidates)
    ? match.candidates.slice(0, 5).flatMap((candidate: JsonRecord) => {
        const displayName = candidate?.display_name;
        if (typeof displayName !== 'string' || !displayName.trim()) return [];
        return [
          {
            championId:
              typeof candidate.champion_id === 'string'
                ? candidate.champion_id
                : undefined,
            displayName: displayName.trim(),
            score: typeof candidate.score === 'number' ? candidate.score : null,
          },
        ];
      })
    : [];
}

function sideTeam(payload: JsonRecord, side: string): JsonRecord {
  const team = payload.teams?.find(
    (candidate: JsonRecord) => candidate?.name === side,
  );
  if (!team) throw new Error(`Candidate payload is missing ${side}.`);
  return team;
}

function buildReviewSlots(
  payload: JsonRecord,
  entry: JsonRecord,
  recognition: JsonRecord,
) {
  const evidence = entry.currentRecognition;
  const unresolvedBans = evidence?.unresolvedBanSlots;
  if (!Array.isArray(unresolvedBans)) {
    throw new Error(`${entry.gameKey}: unresolved ban evidence is missing.`);
  }
  const slots: JsonRecord[] = unresolvedBans.map((slot: JsonRecord) => ({
    kind: 'ban',
    side: slot.side,
    slot: slot.slot,
    status: slot.status ?? 'review',
    reason: slot.reason ?? null,
    score: typeof slot.score === 'number' ? slot.score : null,
    margin: typeof slot.margin === 'number' ? slot.margin : null,
    bbox: Array.isArray(slot.bbox) ? slot.bbox : null,
    candidates: candidateList(slot),
  }));

  const playerMatches = Array.isArray(recognition.players)
    ? recognition.players
    : [];
  const team1Side = recognition.physical_side_map?.team1;
  const team2Side = recognition.physical_side_map?.team2;
  for (const side of ['Blue Side', 'Red Side']) {
    const team = sideTeam(payload, side);
    if (!Array.isArray(team.players) || team.players.length !== 5) {
      throw new Error(`${entry.gameKey}: ${side} must have five players.`);
    }
    const offset = side === team1Side ? 0 : side === team2Side ? 5 : -1;
    if (offset < 0)
      throw new Error(`${entry.gameKey}: physical side mapping is invalid.`);
    for (let slot = 0; slot < 5; slot += 1) {
      const player = team.players[slot];
      const reviewName =
        typeof player?.summoner !== 'string' ||
        !player.summoner.trim() ||
        player.summoner.startsWith('unreviewed-') ||
        (player.nameReviewStatus !== 'reviewed' && !player.identity?.puuid);
      const reviewChampion =
        typeof player?.champion !== 'string' ||
        !player.champion.trim() ||
        player.champion === 'UNKNOWN';
      if (!reviewName && !reviewChampion) continue;
      const match = playerMatches[offset + slot] ?? null;
      slots.push({
        kind: 'player',
        side,
        slot,
        reviewName,
        reviewChampion,
        status: match?.status ?? 'review',
        reason: match?.review_reason ?? null,
        score: typeof match?.score === 'number' ? match.score : null,
        margin: typeof match?.margin === 'number' ? match.margin : null,
        bbox: Array.isArray(match?.bbox) ? match.bbox : null,
        candidates: candidateList(match),
      });
    }
  }
  return slots;
}

async function readJson(filePath: string): Promise<JsonRecord> {
  const value = JSON.parse(await readFile(filePath, 'utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Expected a JSON object: ${filePath}`);
  }
  return value;
}

async function main() {
  const cli = options();
  if (cli.apply && cli.confirmCollection !== cli.collectionId) {
    throw new Error(`Apply requires --confirm-collection=${cli.collectionId}.`);
  }
  if (!process.env.MONGODB_URI?.trim()) throw new Error('Missing MONGODB_URI.');

  const manifest = await readJson(cli.manifest);
  if (
    manifest.collectionId !== cli.collectionId ||
    !Array.isArray(manifest.entries)
  ) {
    throw new Error('Manifest collection or entries are invalid.');
  }
  const importRoot = path.dirname(cli.manifest);
  const candidates = manifest.entries.filter(
    (entry: JsonRecord) =>
      entry.reviewStatus === 'pending_review' &&
      !entry.duplicateOf &&
      entry.parserStatus === 'succeeded',
  );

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
  const report: JsonRecord = {
    mode: cli.apply ? 'apply' : 'dry-run',
    collectionId: cli.collectionId,
    batchId: cli.batchId,
    manifest: cli.manifest,
    candidates: candidates.length,
    entries: [],
  };

  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB_NAME || 'pickl');
    const games = db.collection(
      process.env.MONGODB_GAMES_COLLECTION || 'games',
    );
    const reviews = db.collection(
      process.env.MONGODB_BULK_REVIEW_COLLECTION || 'bulk_import_reviews',
    );
    const reviewFilesBucketName =
      process.env.MONGODB_BULK_REVIEW_FILES_BUCKET ||
      'bulk_import_review_files';
    const bucket = new GridFSBucket(db, {
      bucketName: reviewFilesBucketName,
    });
    const [existingGames, existingReviews] = await Promise.all([
      games
        .find({ collectionId: cli.collectionId }, { projection: { slug: 1 } })
        .toArray(),
      reviews
        .find(
          { collectionId: cli.collectionId, batchId: cli.batchId },
          { projection: { gameKey: 1, sourceHash: 1 } },
        )
        .toArray(),
    ]);
    const existingGameSlugs = new Set(
      existingGames.flatMap((game) =>
        typeof game.slug === 'string' ? [game.slug] : [],
      ),
    );
    const existingReviewByGameKey = new Map(
      existingReviews.flatMap((review) =>
        typeof review.gameKey === 'string'
          ? [[review.gameKey, review] as const]
          : [],
      ),
    );
    if (cli.apply) {
      await reviews.createIndexes([
        {
          key: { collectionId: 1, batchId: 1, gameKey: 1 },
          name: 'bulk_review_collection_batch_game',
          unique: true,
        },
        {
          key: { collectionId: 1, status: 1, gameKey: 1 },
          name: 'bulk_review_collection_status_game',
        },
      ]);
    }

    for (const entry of candidates) {
      const payloadPath = path.resolve(importRoot, entry.payload);
      const recognitionPath = path.resolve(
        importRoot,
        entry.currentRecognition?.recognitionReference,
      );
      const [payload, recognition] = await Promise.all([
        readJson(payloadPath),
        readJson(recognitionPath),
      ]);
      const scoreboardPath = path.resolve(
        String(recognition.scoreboard_path ?? ''),
      );
      const relativeScoreboardPath = path.relative(
        cli.sourceRoot,
        scoreboardPath,
      );
      if (
        !scoreboardPath ||
        relativeScoreboardPath.startsWith('..') ||
        path.isAbsolute(relativeScoreboardPath)
      ) {
        throw new Error(
          `${entry.gameKey}: scoreboard path leaves the source root.`,
        );
      }
      const scoreboardName = path.basename(scoreboardPath);
      const scoreboard = await readFile(scoreboardPath);
      if (
        payload.collectionId !== cli.collectionId ||
        typeof payload.slug !== 'string' ||
        recognition.source_hash !== entry.sourceHash ||
        sha256(scoreboard) !== entry.sourceHash
      ) {
        throw new Error(`${entry.gameKey}: source validation failed.`);
      }
      const reviewSlots = buildReviewSlots(payload, entry, recognition);
      if (existingGameSlugs.has(payload.slug)) {
        report.entries.push({
          gameKey: entry.gameKey,
          action: 'skipped-existing-game',
        });
        continue;
      }
      const existingReview = existingReviewByGameKey.get(entry.gameKey);
      if (existingReview) {
        if (existingReview.sourceHash !== entry.sourceHash) {
          throw new Error(
            `${entry.gameKey}: existing review has a different source hash.`,
          );
        }
        report.entries.push({
          gameKey: entry.gameKey,
          action: 'skipped-existing-review',
        });
        continue;
      }

      const info = imageInfo(scoreboard, scoreboardName);
      if (!cli.apply) {
        report.entries.push({
          gameKey: entry.gameKey,
          action: 'would-queue',
          unresolvedBans: reviewSlots.filter(
            (slot: JsonRecord) => slot.kind === 'ban',
          ).length,
          unresolvedPlayers: reviewSlots.filter(
            (slot: JsonRecord) => slot.kind === 'player',
          ).length,
        });
        continue;
      }

      const upload = bucket.openUploadStream(scoreboardName, {
        contentType: info.type,
        metadata: {
          collectionId: cli.collectionId,
          batchId: cli.batchId,
          gameKey: entry.gameKey,
          sourceHash: entry.sourceHash,
        },
      });
      await pipeline(Readable.from(scoreboard), upload);
      try {
        const now = new Date();
        const result = await reviews.insertOne({
          collectionId: cli.collectionId,
          batchId: cli.batchId,
          gameKey: entry.gameKey,
          sourceFolder: entry.sourceFolder,
          sourceHash: entry.sourceHash,
          status: 'pending_review',
          candidatePayload: payload,
          reviewSlots,
          scoreboard: {
            fileId: upload.id,
            name: scoreboardName,
            type: info.type,
            size: scoreboard.length,
            width: info.width,
            height: info.height,
          },
          savedGameSlug: null,
          completedAt: null,
          createdAt: now,
          updatedAt: now,
        });
        report.entries.push({
          gameKey: entry.gameKey,
          action: 'queued',
          id: String(result.insertedId),
          unresolvedBans: reviewSlots.filter(
            (slot: JsonRecord) => slot.kind === 'ban',
          ).length,
          unresolvedPlayers: reviewSlots.filter(
            (slot: JsonRecord) => slot.kind === 'player',
          ).length,
        });
      } catch (error) {
        await bucket.delete(upload.id).catch(() => undefined);
        throw error;
      }
    }

    const [reviewState] = await reviews
      .aggregate([
        {
          $match: {
            collectionId: cli.collectionId,
            batchId: cli.batchId,
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            pending: {
              $sum: { $cond: [{ $eq: ['$status', 'pending_review'] }, 1, 0] },
            },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
            unresolvedBans: {
              $sum: {
                $size: {
                  $filter: {
                    input: '$reviewSlots',
                    as: 'slot',
                    cond: { $eq: ['$$slot.kind', 'ban'] },
                  },
                },
              },
            },
            unresolvedPlayers: {
              $sum: {
                $size: {
                  $filter: {
                    input: '$reviewSlots',
                    as: 'slot',
                    cond: { $eq: ['$$slot.kind', 'player'] },
                  },
                },
              },
            },
          },
        },
      ])
      .toArray();
    const reviewFileCount = await db
      .collection(`${reviewFilesBucketName}.files`)
      .countDocuments({
        'metadata.collectionId': cli.collectionId,
        'metadata.batchId': cli.batchId,
      });
    report.database = {
      total: reviewState?.total ?? 0,
      pending: reviewState?.pending ?? 0,
      completed: reviewState?.completed ?? 0,
      unresolvedBans: reviewState?.unresolvedBans ?? 0,
      unresolvedPlayers: reviewState?.unresolvedPlayers ?? 0,
      scoreboardFiles: reviewFileCount,
    };
  } finally {
    await client.close();
  }

  report.summary = report.entries.reduce(
    (summary: JsonRecord, entry: JsonRecord) => {
      summary[entry.action] = (summary[entry.action] ?? 0) + 1;
      return summary;
    },
    {},
  );
  console.info(JSON.stringify(report, null, 2));
}

await main();
