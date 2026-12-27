import { env } from '$env/dynamic/private';
import {
  ObjectId,
  type Collection,
  type Document,
  type IndexDescription,
  type WithId,
} from 'mongodb';
import { getDatabase } from '../client';
import { bumpCacheDomainVersionLater } from '../../cache';
import {
  buildGameFilter,
  buildGameFilterConditions,
  buildGameSearchPipeline,
  buildGameSearchFilter,
  normalizeSearchLimit,
  type GameScope,
  type GameScopeFilter,
  type GameSearchCriteria,
} from './query';

export type { GameScope, GameScopeFilter } from './query';

export interface GameSource {
  type: 'filesystem' | 'manual' | 'upload' | string;
  reference?: string;
  importedAt?: string;
  notes?: string;
}

export interface GameDocument extends Document {
  slug?: string;
  collectionId?: string;
  leagueId?: string | null;
  leagueName?: string | null;
  collectionIds?: string[];
  scope?: GameScope | string | null;
  tournamentId?: string | null;
  tournamentName?: string | null;
  tournamentStageId?: string | null;
  tags?: string[];
  sources?: GameSource[];
  meta?: {
    date?: string | null;
    [key: string]: unknown;
  };
  teams?: unknown[];
  players?: unknown[];
  notes?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UpsertGamePayload extends GameDocument {
  slug?: string;
}

export interface UpsertGameResult {
  slug: string;
  upsertedId: string | null;
  matchedCount: number;
  modifiedCount: number;
}

function getCollectionName(): string {
  return env.MONGODB_GAMES_COLLECTION || 'games';
}

function getSearchIndexName(): string {
  return env.MONGODB_GAMES_SEARCH_INDEX || 'games_search';
}

function allowRegexSearchFallback(): boolean {
  return (
    env.MONGODB_SEARCH_FALLBACK === 'regex' ||
    env.ALLOW_MONGO_REGEX_SEARCH === '1'
  );
}

export const SEARCH_RESULT_PROJECTION: Document = {
  slug: 1,
  collectionId: 1,
  leagueId: 1,
  leagueName: 1,
  collectionIds: 1,
  scope: 1,
  tournamentId: 1,
  tournamentName: 1,
  tournamentStageId: 1,
  tags: 1,
  notes: 1,
  meta: 1,
  'teams.name': 1,
  'teams.displayName': 1,
  'teams.shortName': 1,
  'teams.kills_deaths_assists': 1,
  'teams.players.summoner': 1,
  'teams.players.identity': 1,
  'teams.players.champion': 1,
};

export const MATCH_SUMMARY_PROJECTION: Document = {
  slug: 1,
  collectionId: 1,
  leagueId: 1,
  collectionIds: 1,
  scope: 1,
  tournamentId: 1,
  tournamentStageId: 1,
  meta: 1,
  'teams.side': 1,
  'teams.name': 1,
  'teams.displayName': 1,
  'teams.shortName': 1,
  'teams.kills_deaths_assists': 1,
  'teams.team_gold_earned_display': 1,
  'teams.objectives_from_scoreboard_order': 1,
  'teams.bans': 1,
  'teams.players.team': 1,
  'teams.players.summoner': 1,
  'teams.players.identity': 1,
  'teams.players.champion': 1,
  'teams.players.combat': 1,
  'teams.players.damage_dealt': 1,
  'teams.players.damage_taken_and_healed': 1,
  'teams.players.vision': 1,
  'teams.players.income_and_minions': 1,
  'teams.players.misc': 1,
};

export const STATS_GAME_PROJECTION: Document = {
  slug: 1,
  collectionId: 1,
  leagueId: 1,
  collectionIds: 1,
  scope: 1,
  tournamentId: 1,
  tournamentStageId: 1,
  meta: 1,
  'teams.name': 1,
  'teams.displayName': 1,
  'teams.shortName': 1,
  'teams.kills_deaths_assists': 1,
  'teams.team_gold_earned_display': 1,
  'teams.objectives_from_scoreboard_order': 1,
  'teams.bans': 1,
  'teams.players.summoner': 1,
  'teams.players.nameReviewStatus': 1,
  'teams.players.identity': 1,
  'teams.players.champion': 1,
  'teams.players.combat.kda': 1,
  'teams.players.combat.first_blood': 1,
  'teams.players.damage_dealt.total_to_champions': 1,
  'teams.players.damage_dealt.total_damage_to_objectives': 1,
  'teams.players.income_and_minions.gold_earned': 1,
  'teams.players.income_and_minions.minions_killed': 1,
  'teams.players.income_and_minions.neutral_minions_killed': 1,
  'teams.players.vision.vision_score': 1,
  'teams.players.vision.wards_placed': 1,
  'teams.players.misc.towers_destroyed': 1,
  'teams.players.misc.first_blood': 1,
  'teams.players.misc.firstblood': 1,
};

const GAME_INDEXES: IndexDescription[] = [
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
  {
    key: { slug: 1 },
    name: 'games_slug',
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
    key: { collectionId: 1, 'meta.date': -1, createdAt: -1, _id: -1 },
    name: 'games_collection_meta_date',
  },
];

let gameIndexesPromise: Promise<void> | null = null;

function normalizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const parsed = new Date(value);
  if (!Number.isFinite(parsed.valueOf())) {
    const parts = value.split(/[\/\-]/).map((part) => part.trim());
    if (parts.length === 3) {
      const [month, day, year] = parts;
      if (month && day && year) {
        return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
    }
    return null;
  }

  return parsed.toISOString().slice(0, 10);
}

function deriveCollectionId(
  game: Pick<GameDocument, 'collectionId' | 'collectionIds' | 'leagueId'>,
): string | null {
  if (
    typeof game.collectionId === 'string' &&
    game.collectionId.trim().length
  ) {
    return game.collectionId.trim();
  }

  if (Array.isArray(game.collectionIds)) {
    const first = game.collectionIds.find(
      (id) => typeof id === 'string' && id.trim().length,
    );
    if (first) return first.trim();
  }

  if (typeof game.leagueId === 'string' && game.leagueId.trim().length) {
    return game.leagueId.trim();
  }

  return null;
}

function normalizeGameScope(
  game: Pick<GameDocument, 'scope' | 'tournamentId'>,
): GameScope {
  if (game.scope === 'pickup' || game.scope === 'tournament') return game.scope;
  return typeof game.tournamentId === 'string' &&
    game.tournamentId.trim().length
    ? 'tournament'
    : 'pickup';
}

function bumpGameCacheForCollections(collectionIds: string[]): void {
  for (const collectionId of collectionIds) {
    bumpCacheDomainVersionLater('games', [collectionId]);
  }
}

function deriveSlug(game: GameDocument): string | null {
  const dateSegment = parseDate(game.meta?.date ?? null);
  const teams = Array.isArray(game.teams) ? game.teams : [];
  const teamNames = teams
    .map((team) => {
      if (
        team &&
        typeof team === 'object' &&
        'name' in team &&
        typeof (team as Record<string, unknown>).name === 'string'
      ) {
        return normalizeSegment((team as Record<string, string>).name);
      }
      return null;
    })
    .filter((name): name is string => Boolean(name)) as string[];

  if (teamNames.length >= 2) {
    const [teamA, teamB] = teamNames;

    if (dateSegment) {
      return `${dateSegment}-${teamA}-vs-${teamB}`;
    }

    return `${teamA}-vs-${teamB}-${Date.now()}`;
  }

  if (dateSegment) {
    return `match-${dateSegment}-${Date.now()}`;
  }

  return null;
}

function ensureSlug(game: GameDocument): string {
  if (typeof game.slug === 'string' && game.slug.trim().length) {
    return normalizeSegment(game.slug);
  }

  const derived = deriveSlug(game);
  if (derived) return derived;

  return `match-${Date.now()}`;
}

async function getGamesCollection(): Promise<Collection<GameDocument>> {
  const db = await getDatabase();
  return db.collection<GameDocument>(getCollectionName());
}

export async function ensureGameIndexes(): Promise<void> {
  if (!gameIndexesPromise) {
    gameIndexesPromise = getGamesCollection()
      .then((collection) => collection.createIndexes(GAME_INDEXES))
      .then(() => undefined)
      .catch((error) => {
        gameIndexesPromise = null;
        throw error;
      });
  }

  return gameIndexesPromise;
}

function scheduleGameIndexes(): void {
  void ensureGameIndexes().catch((error) => {
    console.warn('[games-repository] Failed to ensure MongoDB indexes', error);
  });
}

export async function listGames(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
  opts?: { projection?: Document },
): Promise<WithId<GameDocument>[]> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();

  const filter = buildGameFilter(collectionId, scopeFilter);
  return collection
    .find(
      filter,
      opts?.projection ? { projection: opts.projection } : undefined,
    )
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
}

export async function getGameBySlugOrId(
  identifier: string,
  collectionId?: string,
): Promise<WithId<GameDocument> | null> {
  const collection = await getGamesCollection();
  const normalizedCollectionId =
    typeof collectionId === 'string' && collectionId.trim().length
      ? collectionId.trim()
      : null;

  if (ObjectId.isValid(identifier)) {
    const byId = await collection.findOne({
      _id: new ObjectId(identifier),
      ...(normalizedCollectionId
        ? { collectionId: normalizedCollectionId }
        : {}),
    });
    if (byId) return byId;
  }

  return collection.findOne({
    slug: identifier,
    ...(normalizedCollectionId ? { collectionId: normalizedCollectionId } : {}),
  });
}

export async function upsertGame(
  game: UpsertGamePayload,
): Promise<UpsertGameResult> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const now = new Date();
  const slug = ensureSlug(game);
  const collectionId = deriveCollectionId(game);

  if (!collectionId) {
    throw new Error('[games] collectionId is required to save a game.');
  }

  const {
    _id: _omit,
    createdAt: createdAtInput,
    collectionIds: _legacyCollectionIds,
    leagueId: _legacyLeagueId,
    ...rest
  } = game;
  const canonicalPayload = {
    ...rest,
    collectionId,
    scope: normalizeGameScope(rest),
  };

  const result = await collection.updateOne(
    { collectionId, slug },
    {
      $set: {
        ...canonicalPayload,
        slug,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: createdAtInput ?? now,
      },
    },
    { upsert: true },
  );

  bumpGameCacheForCollections([collectionId.trim().toLowerCase()]);

  return {
    slug,
    upsertedId: result.upsertedId ? result.upsertedId.toString() : null,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

export async function addCollectionToGame(
  slug: string,
  collectionId?: string,
  scope?: 'pickup' | 'tournament',
): Promise<void> {
  if (!collectionId && !scope) return;

  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const update: Record<string, unknown> = { $set: {} };

  if (collectionId) {
    (update.$set as Record<string, unknown>).collectionId = collectionId;
  }

  if (scope) {
    (update.$set as Record<string, unknown>).scope = scope;
  }

  await collection.updateOne({ slug }, update);

  if (collectionId) {
    bumpGameCacheForCollections([collectionId.trim().toLowerCase()]);
  }
}

// pagination helpers and paged list

export async function countGames(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): Promise<number> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();

  const filter = buildGameFilter(collectionId, scopeFilter);
  return collection.countDocuments(filter);
}

export async function listGamesOffset(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
  opts?: { limit?: number; skip?: number; projection?: Document },
): Promise<WithId<GameDocument>[]> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const limit = Math.max(1, Math.min(50, opts?.limit ?? 10));
  const skip = Math.max(0, opts?.skip ?? 0);
  const filter = buildGameFilter(collectionId, scopeFilter);

  return collection
    .find(
      filter,
      opts?.projection ? { projection: opts.projection } : undefined,
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .toArray();
}

export interface GameCursorValue {
  createdAt: Date;
  id: ObjectId;
}

export interface ListGamesCursorPageOptions {
  limit?: number;
  cursor?: string | null;
  skip?: number;
  projection?: Document;
}

export interface ListGamesCursorPageResult {
  docs: WithId<GameDocument>[];
  nextCursor: string | null;
  hasMore: boolean;
}

export function encodeGameCursor(
  game: Pick<WithId<GameDocument>, '_id' | 'createdAt'>,
): string | null {
  if (!(game.createdAt instanceof Date) || !ObjectId.isValid(game._id))
    return null;
  return Buffer.from(
    JSON.stringify({
      createdAt: game.createdAt.toISOString(),
      id: game._id.toString(),
    }),
  ).toString('base64url');
}

export function decodeGameCursor(
  cursor?: string | null,
): GameCursorValue | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as {
      createdAt?: string;
      id?: string;
    };
    const createdAt = new Date(parsed.createdAt ?? '');
    if (
      !Number.isFinite(createdAt.valueOf()) ||
      !parsed.id ||
      !ObjectId.isValid(parsed.id)
    ) {
      return null;
    }
    return {
      createdAt,
      id: new ObjectId(parsed.id),
    };
  } catch {
    return null;
  }
}

function combineGameConditions(conditions: Document[]): Document {
  if (conditions.length === 0) return {};
  if (conditions.length === 1) return conditions[0];
  return { $and: conditions };
}

function canInlineCondition(condition: Document, target: Document): boolean {
  const entries = Object.entries(condition);
  return (
    entries.length > 0 &&
    entries.every(([key]) => !key.startsWith('$') && target[key] === undefined)
  );
}

function mergeCursorBranch(conditions: Document[], branch: Document): Document {
  const merged: Document = {};
  const complexConditions: Document[] = [];

  for (const condition of conditions) {
    if (canInlineCondition(condition, branch)) {
      Object.assign(merged, condition);
    } else {
      complexConditions.push(condition);
    }
  }

  Object.assign(merged, branch);

  return complexConditions.length
    ? { $and: [...complexConditions, merged] }
    : merged;
}

function withCursorFilter(
  conditions: Document[],
  cursor?: GameCursorValue | null,
): Document {
  if (!cursor) return combineGameConditions(conditions);
  const cursorFilter = {
    $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ],
  };

  if (!conditions.length) return cursorFilter;

  return {
    $or: cursorFilter.$or.map((branch) =>
      mergeCursorBranch(conditions, branch),
    ),
  };
}

export async function listGamesCursorPage(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
  opts?: ListGamesCursorPageOptions,
): Promise<ListGamesCursorPageResult> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const limit = Math.max(1, Math.min(50, opts?.limit ?? 10));
  const skip = Math.max(0, opts?.skip ?? 0);
  const cursor = decodeGameCursor(opts?.cursor);
  const filter = withCursorFilter(
    buildGameFilterConditions(collectionId, scopeFilter),
    cursor,
  );

  const docs = await collection
    .find(
      filter,
      opts?.projection ? { projection: opts.projection } : undefined,
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit + 1)
    .toArray();

  const pageDocs = docs.slice(0, limit);
  const last = pageDocs[pageDocs.length - 1];

  return {
    docs: pageDocs,
    hasMore: docs.length > limit,
    nextCursor: docs.length > limit && last ? encodeGameCursor(last) : null,
  };
}

export async function searchGames(
  criteria: GameSearchCriteria,
): Promise<WithId<GameDocument>[]> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const limit = normalizeSearchLimit(criteria.limit, 10, 25);

  try {
    return await collection
      .aggregate<WithId<GameDocument>>(
        buildGameSearchPipeline(criteria, {
          indexName: getSearchIndexName(),
          limit,
          projection: SEARCH_RESULT_PROJECTION,
        }),
      )
      .toArray();
  } catch (error) {
    if (!allowRegexSearchFallback()) {
      throw new Error(
        `[games-search] Atlas Search failed and regex fallback is disabled: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    console.warn(
      '[games-search] Atlas Search failed; using explicit regex fallback',
      error,
    );
    const filter = buildGameSearchFilter(criteria);
    return collection
      .find(filter, { projection: SEARCH_RESULT_PROJECTION })
      .sort({ 'meta.date': -1, createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
  }
}

export async function listPickupSeasonCounts(
  collectionId?: string,
): Promise<Array<{ id: string; label: string; games: number }>> {
  const collection = await getGamesCollection();
  scheduleGameIndexes();
  const rows = await collection
    .aggregate<{
      _id: string;
      games: number;
    }>(buildPickupSeasonCountsPipeline(collectionId))
    .toArray();

  return rows.map((row) => ({ id: row._id, label: row._id, games: row.games }));
}

export function buildPickupSeasonCountsPipeline(
  collectionId?: string,
): Document[] {
  const filter = buildGameFilter(collectionId, { scope: 'pickup' });

  return [
    { $match: filter },
    {
      $project: {
        yearMatch: {
          $regexFind: {
            input: { $ifNull: [{ $toString: '$meta.date' }, ''] },
            regex: /(20\d{2}|19\d{2})/,
          },
        },
      },
    },
    {
      $project: {
        year: { $arrayElemAt: ['$yearMatch.captures', 0] },
      },
    },
    { $match: { year: { $type: 'string' } } },
    {
      $group: {
        _id: { $concat: ['S', '$year'] },
        games: { $sum: 1 },
      },
    },
    { $sort: { _id: -1 } },
  ];
}
