import type {
  StatsPageData,
  StatsScopeFilter,
  StatsSection,
} from './stats/types';
import { buildStatsData } from './stats/accumulator';
import { buildPickupSeasonProjection } from './stats/builders/seasons';
import { loadGames } from './stats/loaders';
import {
  getStatsSnapshot,
  saveStatsSnapshot,
} from './mongo/stats/snapshots-repository';
import { redisAvailable, redisGet, redisSet } from './redis';
import { hasMongoConfiguration } from './mongo/client';
import { listPickupSeasonCounts } from './mongo/games/repository';
import {
  createVersionedRedisKey,
  getCacheDomainVersion,
  getCacheDomainVersions,
  logCacheMetric,
  normalizeCachePart,
  normalizeScopeKey,
} from './cache';
import { withPerfSpan } from './perf';

export type {
  ChampionAnalyticsEntry,
  ChampionDetail,
  PlayerDetail,
  StatsPageData,
  StatsScopeFilter,
  StatsSection,
} from './stats/types';

const STATS_CACHE_TTL_MS = 30_000;
const PICKUP_SEASONS_CACHE_TTL_MS = 60_000;
const STATS_SNAPSHOT_TTL_MS = 5 * 60 * 1000;
const STATS_REDIS_TTL_SECONDS = 10 * 60;

type CacheKey = string;
type PickupSeason = NonNullable<StatsPageData['pickupSeasons']>[number];

interface LoadStatsOptions {
  sections?: readonly StatsSection[];
  forceRecompute?: boolean;
}

interface StatsCacheEntry {
  data: StatsPageData;
  expiresAt: number;
  collectionId: string;
  scopeKey: string;
}

const statsCache = new Map<CacheKey, StatsCacheEntry>();
const statsCachePromises = new Map<CacheKey, Promise<StatsPageData>>();
const pickupSeasonsCache = new Map<
  string,
  { data: PickupSeason[]; expiresAt: number }
>();
const pickupSeasonsPromises = new Map<string, Promise<PickupSeason[]>>();

const FULL_STATS_SECTIONS: readonly StatsSection[] = [
  'overview',
  'teams',
  'playerHighlights',
  'players',
  'championAnalytics',
  'champions',
  'timeline',
  'pickupSeasons',
  'sourceSummary',
];

function normalizeCollectionId(collectionId?: string): string {
  return collectionId?.trim().toLowerCase() || 'default';
}

function createScopeCacheKey(scope?: StatsScopeFilter): string {
  return normalizeScopeKey(scope);
}

function normalizeStatsSections(sections?: readonly StatsSection[]): {
  sections: readonly StatsSection[];
  cacheSegment: string;
} {
  if (!sections?.length) {
    return { sections: FULL_STATS_SECTIONS, cacheSegment: 'full' };
  }
  const uniqueSections = Array.from(new Set(sections)).sort();
  return {
    sections: uniqueSections,
    cacheSegment: `sections:${uniqueSections.join(',')}`,
  };
}

function createStatsCacheKey(
  collectionId?: string,
  scope?: StatsScopeFilter,
  cacheSegment = 'full',
  version: number | string = 0,
): CacheKey {
  return `${version}::${normalizeCollectionId(collectionId)}::${createScopeCacheKey(scope)}::${cacheSegment}`;
}

function createStatsSnapshotScopeKey(
  scopeKey: string,
  cacheSegment: string,
  version: number | string,
): string {
  return [
    `scope=${scopeKey}`,
    `section=${normalizeCachePart(cacheSegment)}`,
    `version=${normalizeCachePart(version)}`,
  ].join('|');
}

function prunePendingPromises(predicate: (key: CacheKey) => boolean): void {
  for (const key of statsCachePromises.keys()) {
    if (predicate(key)) statsCachePromises.delete(key);
  }
}

function invalidatePickupSeasonsCache(collectionId?: string): void {
  if (!collectionId) {
    pickupSeasonsCache.clear();
    pickupSeasonsPromises.clear();
    return;
  }
  const normalizedCollectionId = normalizeCollectionId(collectionId);
  for (const key of pickupSeasonsCache.keys()) {
    const [, keyCollection] = key.split('::');
    if (keyCollection === normalizedCollectionId)
      pickupSeasonsCache.delete(key);
  }
  for (const key of pickupSeasonsPromises.keys()) {
    const [, keyCollection] = key.split('::');
    if (keyCollection === normalizedCollectionId) {
      pickupSeasonsPromises.delete(key);
    }
  }
}

export function invalidateStatsCache(
  options: { collectionId?: string; scope?: StatsScopeFilter } = {},
): void {
  const hasStatsCache = statsCache.size > 0 || statsCachePromises.size > 0;
  const hasPickupSeasonsCache =
    pickupSeasonsCache.size > 0 || pickupSeasonsPromises.size > 0;
  if (!hasStatsCache && !hasPickupSeasonsCache) return;

  const normalizedCollection = options.collectionId
    ? normalizeCollectionId(options.collectionId)
    : undefined;
  const scopeKey = options.scope
    ? createScopeCacheKey(options.scope)
    : undefined;
  if (!normalizedCollection && !scopeKey) {
    statsCache.clear();
    statsCachePromises.clear();
    invalidatePickupSeasonsCache();
    return;
  }
  if (options.collectionId) invalidatePickupSeasonsCache(options.collectionId);

  for (const [key, entry] of statsCache.entries()) {
    const matchesCollection = normalizedCollection
      ? entry.collectionId === normalizedCollection
      : true;
    const matchesScope = scopeKey ? entry.scopeKey === scopeKey : true;
    if (matchesCollection && matchesScope) statsCache.delete(key);
  }
  prunePendingPromises((key) => {
    const [, keyCollection, keyScope] = key.split('::');
    const matchesCollection = normalizedCollection
      ? keyCollection === normalizedCollection
      : true;
    const matchesScope = scopeKey ? keyScope === scopeKey : true;
    return matchesCollection && matchesScope;
  });
}

export async function loadPickupSeasons(
  collectionId?: string,
): Promise<PickupSeason[]> {
  const normalizedCollectionId = normalizeCollectionId(collectionId);
  const cacheVersion = await getCacheDomainVersion('games', [
    normalizedCollectionId,
  ]);
  const cacheKey = `${cacheVersion}::${normalizedCollectionId}`;
  const cached = pickupSeasonsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const pending = pickupSeasonsPromises.get(cacheKey);
  if (pending) return pending;

  const promise = withPerfSpan(
    'stats.pickupSeasons.compute',
    () => buildPickupSeasons(collectionId),
    { collectionId: normalizedCollectionId },
  );
  pickupSeasonsPromises.set(cacheKey, promise);
  try {
    const data = await promise;
    pickupSeasonsCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + PICKUP_SEASONS_CACHE_TTL_MS,
    });
    return data;
  } finally {
    pickupSeasonsPromises.delete(cacheKey);
  }
}

async function buildPickupSeasons(
  collectionId?: string,
): Promise<PickupSeason[]> {
  if (hasMongoConfiguration()) {
    try {
      const mongoSeasons = await listPickupSeasonCounts(collectionId);
      if (mongoSeasons.length) return mongoSeasons;
    } catch (error) {
      console.warn(
        '[stats-aggregator] Failed to load pickup seasons from MongoDB:',
        error,
      );
    }
  }
  return buildPickupSeasonProjection(
    await loadGames(collectionId, { scope: 'pickup' }),
  );
}

export async function loadStats(
  collectionId?: string,
  scope?: StatsScopeFilter,
  options: LoadStatsOptions = {},
): Promise<StatsPageData> {
  const sectionConfig = normalizeStatsSections(options.sections);
  const normalizedCollectionId = normalizeCollectionId(collectionId);
  const scopeKey = createScopeCacheKey(scope);
  const [gamesVersion, collectionVersion] = await getCacheDomainVersions([
    { domain: 'games', scopeParts: [normalizedCollectionId] },
    { domain: 'collection', scopeParts: [normalizedCollectionId] },
  ]);
  const cacheVersion = `${gamesVersion}.${collectionVersion}`;
  const cacheKey = createStatsCacheKey(
    collectionId,
    scope,
    sectionConfig.cacheSegment,
    cacheVersion,
  );
  const snapshotScopeKey = createStatsSnapshotScopeKey(
    scopeKey,
    sectionConfig.cacheSegment,
    cacheVersion,
  );
  const redisCacheKey = createVersionedRedisKey(
    'stats',
    cacheVersion,
    normalizedCollectionId,
    scopeKey,
    sectionConfig.cacheSegment,
  );
  const forceRecompute = options.forceRecompute === true;

  if (!forceRecompute) {
    const cached = statsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    const pending = statsCachePromises.get(cacheKey);
    if (pending) return pending;
  }

  if (!forceRecompute && redisAvailable) {
    const redisCached = await redisGet<StatsPageData>(redisCacheKey).catch(
      () => null,
    );
    if (redisCached) {
      logCacheMetric('stats', 'hit', redisCacheKey);
      statsCache.set(cacheKey, {
        data: redisCached,
        expiresAt: Date.now() + STATS_CACHE_TTL_MS,
        collectionId: normalizedCollectionId,
        scopeKey,
      });
      return redisCached;
    }
    logCacheMetric('stats', 'miss', redisCacheKey);
  }

  if (!forceRecompute) {
    const snapshot = await withPerfSpan(
      'stats.snapshot.get',
      () =>
        getStatsSnapshot(normalizedCollectionId, snapshotScopeKey).catch(
          () => null,
        ),
      {
        collectionId: normalizedCollectionId,
        scope: scopeKey,
        section: sectionConfig.cacheSegment,
      },
    );
    if (
      snapshot &&
      (!snapshot.expiresAt || snapshot.expiresAt.getTime() > Date.now())
    ) {
      statsCache.set(cacheKey, {
        data: snapshot.data,
        expiresAt: Date.now() + STATS_CACHE_TTL_MS,
        collectionId: normalizedCollectionId,
        scopeKey,
      });
      return snapshot.data;
    }
  }

  const computePromise = withPerfSpan(
    'stats.compute',
    () => buildStatsData(collectionId, scope, sectionConfig.sections),
    {
      collectionId: normalizedCollectionId,
      scope: scopeKey,
      section: sectionConfig.cacheSegment,
    },
  );
  statsCachePromises.set(cacheKey, computePromise);

  try {
    const result = await computePromise;
    void saveStatsSnapshot({
      collectionId: normalizedCollectionId,
      scopeKey: snapshotScopeKey,
      data: result,
      ttlMs: STATS_SNAPSHOT_TTL_MS,
    }).catch((error) => {
      console.warn('[stats-aggregator] Failed to save stats snapshot', error);
    });
    if (redisAvailable) {
      void redisSet(redisCacheKey, result, {
        ttlSeconds: STATS_REDIS_TTL_SECONDS,
      }).catch((error) => {
        console.warn('[stats-aggregator] Failed to set redis cache', error);
      });
      logCacheMetric('stats', 'set', redisCacheKey, {
        ttlSeconds: STATS_REDIS_TTL_SECONDS,
        sections: sectionConfig.cacheSegment,
      });
    }
    statsCache.set(cacheKey, {
      data: result,
      expiresAt: Date.now() + STATS_CACHE_TTL_MS,
      collectionId: normalizedCollectionId,
      scopeKey,
    });
    return result;
  } finally {
    statsCachePromises.delete(cacheKey);
  }
}
