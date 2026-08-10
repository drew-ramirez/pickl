export type GameScope = 'pickup' | 'tournament';

export interface GameScopeFilter {
  scope?: GameScope;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
  inhouseSeason?: string | null;
}

export interface GameSearchCriteria extends GameScopeFilter {
  collectionId?: string;
  query?: string;
  players?: string[];
  champions?: string[];
  teams?: string[];
  scopes?: string[];
  from?: string;
  to?: string;
  limit?: number;
}

export type GameMongoFilter = Record<string, unknown>;

const MAX_SEARCH_TOKEN_LENGTH = 80;
const MAX_FILTER_TOKENS = 8;
const DEFAULT_SEARCH_INDEX = 'games_search';
const SEARCH_TEXT_PATHS = [
  'slug',
  'leagueName',
  'tournamentName',
  'notes',
  'tags',
  'meta.date',
  'meta.game_id',
  'meta.scope',
  'teams.name',
  'teams.displayName',
  'teams.shortName',
  'teams.players.summoner',
  'teams.players.identity.riotId',
  'teams.players.identity.gameName',
  'teams.players.champion',
];

const nonEmpty = (value: string | null | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed?.length ? trimmed : undefined;
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const regexContains = (value: string): GameMongoFilter => ({
  $regex: escapeRegex(value.slice(0, MAX_SEARCH_TOKEN_LENGTH)),
  $options: 'i',
});

export function normalizeSearchTokens(
  values: Array<string | null | undefined>,
): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const value of values) {
    const trimmed = nonEmpty(value);
    if (!trimmed) continue;
    const normalized = trimmed.toLowerCase().slice(0, MAX_SEARCH_TOKEN_LENGTH);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    tokens.push(normalized);
    if (tokens.length >= MAX_FILTER_TOKENS) break;
  }

  return tokens;
}

function exactTokensByNormalized(
  values: Array<string | null | undefined>,
): Map<string, string> {
  const exact = new Map<string, string>();
  for (const value of values) {
    const trimmed = nonEmpty(value);
    if (!trimmed) continue;
    const bounded = trimmed.slice(0, MAX_SEARCH_TOKEN_LENGTH);
    const normalized = bounded.toLowerCase();
    if (!exact.has(normalized)) exact.set(normalized, bounded);
    if (exact.size >= MAX_FILTER_TOKENS) break;
  }
  return exact;
}

export function normalizeSearchLimit(
  value: unknown,
  fallback = 10,
  max = 25,
): number {
  const parsed = Number(value);
  const next = Number.isFinite(parsed) ? parsed : fallback;
  return Math.max(1, Math.min(max, Math.trunc(next)));
}

function combineConditions(conditions: GameMongoFilter[]): GameMongoFilter {
  if (conditions.length === 0) return {};
  if (conditions.length === 1) return conditions[0];
  return { $and: conditions };
}

export function buildGameFilterConditions(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): GameMongoFilter[] {
  const conditions: GameMongoFilter[] = [];
  const normalizedCollectionId = nonEmpty(collectionId);

  if (normalizedCollectionId) {
    conditions.push({ collectionId: normalizedCollectionId });
  }

  const requestedScope = scopeFilter?.scope;
  const requestedTournamentId = nonEmpty(
    scopeFilter?.tournamentId ?? undefined,
  );
  const requestedStageId = nonEmpty(
    scopeFilter?.tournamentStageId ?? undefined,
  );

  if (requestedScope === 'pickup') {
    conditions.push({ scope: 'pickup' });
  } else if (requestedScope === 'tournament') {
    conditions.push({ scope: 'tournament' });
  }

  if (requestedTournamentId) {
    conditions.push({ tournamentId: requestedTournamentId });
  }

  if (requestedStageId) {
    conditions.push({ tournamentStageId: requestedStageId });
  }

  return conditions;
}

export function buildGameFilter(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): GameMongoFilter {
  return combineConditions(
    buildGameFilterConditions(collectionId, scopeFilter),
  );
}

function scopeSearchCondition(scope: string): GameMongoFilter {
  if (scope === 'inhouse' || scope === 'pickup') {
    return { scope: 'pickup' };
  }

  if (scope === 'tournament') {
    return { scope: 'tournament' };
  }

  const regex = regexContains(scope);
  return {
    $or: [{ scope: regex }, { 'meta.scope': regex }],
  };
}

export function buildGameSearchFilter(
  criteria: GameSearchCriteria,
): GameMongoFilter {
  const conditions = buildGameFilterConditions(criteria.collectionId, {
    scope: criteria.scope,
    tournamentId: criteria.tournamentId,
    tournamentStageId: criteria.tournamentStageId,
    inhouseSeason: criteria.inhouseSeason,
  });

  const query = nonEmpty(criteria.query);
  if (query) {
    const regex = regexContains(query);
    conditions.push({
      $or: [
        { slug: regex },
        { leagueName: regex },
        { tournamentName: regex },
        { tags: regex },
        { notes: regex },
        { 'meta.date': regex },
        { 'meta.game_id': regex },
        { 'teams.name': regex },
        { 'teams.displayName': regex },
        { 'teams.shortName': regex },
        { 'teams.players.summoner': regex },
        { 'teams.players.identity.riotId': regex },
        { 'teams.players.identity.gameName': regex },
        { 'teams.players.champion': regex },
      ],
    });
  }

  const exactPlayers = exactTokensByNormalized(criteria.players ?? []);
  for (const player of normalizeSearchTokens(criteria.players ?? [])) {
    const regex = regexContains(player);
    conditions.push({
      $or: [
        { 'teams.players.summoner': regex },
        { 'teams.players.identity.riotId': regex },
        { 'teams.players.identity.gameName': regex },
        {
          'teams.players.identity.puuid': exactPlayers.get(player) ?? player,
        },
      ],
    });
  }

  for (const champion of normalizeSearchTokens(criteria.champions ?? [])) {
    conditions.push({ 'teams.players.champion': regexContains(champion) });
  }

  for (const team of normalizeSearchTokens(criteria.teams ?? [])) {
    const regex = regexContains(team);
    conditions.push({
      $or: [
        { 'teams.name': regex },
        { 'teams.displayName': regex },
        { 'teams.shortName': regex },
      ],
    });
  }

  for (const scope of normalizeSearchTokens(criteria.scopes ?? [])) {
    conditions.push(scopeSearchCondition(scope));
  }

  const dateFilter: GameMongoFilter = {};
  const from = nonEmpty(criteria.from);
  const to = nonEmpty(criteria.to);
  if (from) dateFilter.$gte = from;
  if (to) dateFilter.$lte = to;
  if (Object.keys(dateFilter).length) {
    conditions.push({ 'meta.date': dateFilter });
  }

  return combineConditions(conditions);
}

function buildDateFilter(criteria: GameSearchCriteria): GameMongoFilter | null {
  const dateFilter: GameMongoFilter = {};
  const from = nonEmpty(criteria.from);
  const to = nonEmpty(criteria.to);
  if (from) dateFilter.$gte = from;
  if (to) dateFilter.$lte = to;
  return Object.keys(dateFilter).length ? { 'meta.date': dateFilter } : null;
}

function textSearch(query: string, path: string | string[]): GameMongoFilter {
  return {
    text: {
      query,
      path,
      fuzzy: {
        maxEdits: 1,
        prefixLength: 2,
      },
    },
  };
}

function exactSearch(path: string, value: string): GameMongoFilter {
  return {
    equals: {
      path,
      value,
    },
  };
}

function buildAtlasSearchCompound(
  criteria: GameSearchCriteria,
): GameMongoFilter {
  const must: GameMongoFilter[] = [];
  const filter: GameMongoFilter[] = [];

  const collectionId = nonEmpty(criteria.collectionId);
  if (collectionId) filter.push(exactSearch('collectionId', collectionId));

  if (criteria.scope === 'pickup' || criteria.scope === 'tournament') {
    filter.push(exactSearch('scope', criteria.scope));
  }

  const tournamentId = nonEmpty(criteria.tournamentId ?? undefined);
  if (tournamentId) filter.push(exactSearch('tournamentId', tournamentId));

  const tournamentStageId = nonEmpty(criteria.tournamentStageId ?? undefined);
  if (tournamentStageId)
    filter.push(exactSearch('tournamentStageId', tournamentStageId));

  const query = nonEmpty(criteria.query);
  if (query) {
    must.push(textSearch(query, SEARCH_TEXT_PATHS));
  }

  const exactPlayers = exactTokensByNormalized(criteria.players ?? []);
  for (const player of normalizeSearchTokens(criteria.players ?? [])) {
    must.push({
      compound: {
        should: [
          textSearch(player, [
            'teams.players.summoner',
            'teams.players.identity.riotId',
            'teams.players.identity.gameName',
          ]),
          exactSearch(
            'teams.players.identity.puuid',
            exactPlayers.get(player) ?? player,
          ),
        ],
        minimumShouldMatch: 1,
      },
    });
  }

  for (const champion of normalizeSearchTokens(criteria.champions ?? [])) {
    must.push(textSearch(champion, 'teams.players.champion'));
  }

  for (const team of normalizeSearchTokens(criteria.teams ?? [])) {
    must.push(
      textSearch(team, ['teams.name', 'teams.displayName', 'teams.shortName']),
    );
  }

  for (const scope of normalizeSearchTokens(criteria.scopes ?? [])) {
    if (scope === 'inhouse' || scope === 'pickup') {
      filter.push(exactSearch('scope', 'pickup'));
    } else if (scope === 'tournament') {
      filter.push(exactSearch('scope', 'tournament'));
    } else {
      must.push(textSearch(scope, ['scope', 'meta.scope']));
    }
  }

  if (!must.length && !filter.length) {
    filter.push({ exists: { path: 'collectionId' } });
  }

  return {
    ...(must.length ? { must } : {}),
    ...(filter.length ? { filter } : {}),
  };
}

export function buildGameSearchPostMatch(
  criteria: GameSearchCriteria,
): GameMongoFilter {
  const conditions = buildGameFilterConditions(criteria.collectionId, {
    scope: criteria.scope,
    tournamentId: criteria.tournamentId,
    tournamentStageId: criteria.tournamentStageId,
    inhouseSeason: criteria.inhouseSeason,
  });
  const dateFilter = buildDateFilter(criteria);
  if (dateFilter) conditions.push(dateFilter);
  return combineConditions(conditions);
}

export function buildGameSearchPipeline(
  criteria: GameSearchCriteria,
  options?: {
    indexName?: string;
    limit?: number;
    projection?: GameMongoFilter;
  },
): GameMongoFilter[] {
  const limit = normalizeSearchLimit(options?.limit ?? criteria.limit, 10, 25);
  const pipeline: GameMongoFilter[] = [
    {
      $search: {
        index: options?.indexName ?? DEFAULT_SEARCH_INDEX,
        compound: buildAtlasSearchCompound(criteria),
      },
    },
  ];

  const postMatch = buildGameSearchPostMatch(criteria);
  if (Object.keys(postMatch).length) {
    pipeline.push({ $match: postMatch });
  }

  pipeline.push(
    {
      $sort: {
        score: { $meta: 'searchScore' },
        'meta.date': -1,
        createdAt: -1,
        _id: -1,
      },
    },
    { $limit: limit },
  );

  if (options?.projection) {
    pipeline.push({
      $project: {
        ...options.projection,
        score: { $meta: 'searchScore' },
      },
    });
  }

  return pipeline;
}
