import type { GameScopeFilter } from './mongo/games/query';
import {
  logCache,
  redisAvailable,
  redisGet,
  redisIncrement,
  redisKey,
  redisMGet,
} from './redis';
import { withPerfSpan } from './perf';

const CACHE_PREFIX = 'cache';
const DEFAULT_VERSION_MEMO_TTL_MS = 500;

export type CacheDomain =
  | 'admin-logs'
  | 'bracket'
  | 'collection'
  | 'games'
  | 'matches'
  | 'pickems'
  | 'stats';

export type CacheMetricEvent = 'hit' | 'miss' | 'set' | 'skip' | 'error';

export interface CacheMetricSnapshot {
  hit: number;
  miss: number;
  set: number;
  skip: number;
  error: number;
}

const cacheMetrics = new Map<CacheDomain, CacheMetricSnapshot>();
const versionMemo = new Map<
  string,
  { value?: number; pending?: Promise<number>; expiresAt: number }
>();

const emptyMetrics = (): CacheMetricSnapshot => ({
  hit: 0,
  miss: 0,
  set: 0,
  skip: 0,
  error: 0,
});

export function normalizeCachePart(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) return 'all';
  const normalized = String(value).trim().toLowerCase();
  if (!normalized.length) return 'all';
  return encodeURIComponent(normalized).replace(/%/g, '~').toLowerCase();
}

function cleanScopeValue(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed?.length ? trimmed : undefined;
}

export function normalizeScopeKey(scope?: GameScopeFilter | null): string {
  const scopeName = cleanScopeValue(scope?.scope);
  const tournamentId = cleanScopeValue(scope?.tournamentId ?? undefined);
  const tournamentStageId = cleanScopeValue(
    scope?.tournamentStageId ?? undefined,
  );
  const inhouseSeason = cleanScopeValue(scope?.inhouseSeason ?? undefined);

  if (!scopeName && !tournamentId && !tournamentStageId && !inhouseSeason) {
    return 'all';
  }

  return [
    scopeName ? `scope=${normalizeCachePart(scopeName)}` : null,
    tournamentId ? `tournament=${normalizeCachePart(tournamentId)}` : null,
    tournamentStageId ? `stage=${normalizeCachePart(tournamentStageId)}` : null,
    inhouseSeason ? `season=${normalizeCachePart(inhouseSeason)}` : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join('|');
}

export function createVersionKey(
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

export function createVersionedRedisKey(
  domain: CacheDomain,
  version: number | string,
  ...parts: Array<string | number | boolean | null | undefined>
): string {
  return redisKey(
    CACHE_PREFIX,
    domain,
    `v${normalizeCachePart(version)}`,
    ...parts.map(normalizeCachePart),
  );
}

function parseMemoTtlMs(): number {
  const parsed = Number(
    process.env.CACHE_VERSION_MEMO_TTL_MS ?? DEFAULT_VERSION_MEMO_TTL_MS,
  );
  return Number.isFinite(parsed)
    ? Math.max(0, parsed)
    : DEFAULT_VERSION_MEMO_TTL_MS;
}

function parseCacheVersion(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function getMemoEntry(
  key: string,
  now = Date.now(),
): number | Promise<number> | null {
  const ttlMs = parseMemoTtlMs();
  if (ttlMs <= 0) return null;
  const entry = versionMemo.get(key);
  if (!entry || entry.expiresAt <= now) {
    versionMemo.delete(key);
    return null;
  }
  if (entry.value !== undefined) return entry.value;
  return entry.pending ?? null;
}

function setMemoValue(key: string, value: number): void {
  const ttlMs = parseMemoTtlMs();
  if (ttlMs <= 0) return;
  versionMemo.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function setMemoPending(key: string, pending: Promise<number>): void {
  const ttlMs = parseMemoTtlMs();
  if (ttlMs <= 0) return;
  versionMemo.set(key, {
    pending,
    expiresAt: Date.now() + ttlMs,
  });
}

async function readCacheDomainVersion(key: string): Promise<number> {
  const value = await withPerfSpan(
    'cache.version.get',
    () => redisGet<number | string>(key),
    {
      keys: 1,
    },
  );
  return parseCacheVersion(value);
}

export async function getCacheDomainVersion(
  domain: CacheDomain,
  scopeParts: Array<string | number | boolean | null | undefined> = [],
): Promise<number> {
  if (!redisAvailable) return 0;
  const key = createVersionKey(domain, ...scopeParts);
  const memoized = getMemoEntry(key);
  if (typeof memoized === 'number') return memoized;
  if (memoized) return memoized;

  const pending = readCacheDomainVersion(key);
  setMemoPending(key, pending);
  const version = await pending;
  setMemoValue(key, version);
  return version;
}

export async function getCacheDomainVersions(
  requests: Array<{
    domain: CacheDomain;
    scopeParts?: Array<string | number | boolean | null | undefined>;
  }>,
): Promise<number[]> {
  if (!redisAvailable || !requests.length) return requests.map(() => 0);
  const keys = requests.map((request) =>
    createVersionKey(request.domain, ...(request.scopeParts ?? [])),
  );
  const results = new Array<number>(keys.length);
  const pendingMemoReads: Array<Promise<void>> = [];
  const missing: Array<{ key: string; index: number }> = [];

  keys.forEach((key, index) => {
    const memoized = getMemoEntry(key);
    if (typeof memoized === 'number') {
      results[index] = memoized;
      return;
    }
    if (memoized) {
      pendingMemoReads.push(
        memoized.then((value) => {
          results[index] = value;
        }),
      );
      return;
    }
    missing.push({ key, index });
  });

  if (missing.length) {
    const missingKeys = missing.map((entry) => entry.key);
    const batchPromise = withPerfSpan(
      'cache.version.mget',
      () => redisMGet<Array<number | string | null>>(missingKeys),
      { keys: missingKeys.length },
    ).then((values) =>
      missing.map((_, index) => parseCacheVersion(values?.[index])),
    );

    missing.forEach((entry, index) => {
      setMemoPending(
        entry.key,
        batchPromise.then((versions) => versions[index] ?? 0),
      );
    });

    const versions = await batchPromise;
    missing.forEach((entry, index) => {
      const version = versions[index] ?? 0;
      results[entry.index] = version;
      setMemoValue(entry.key, version);
    });
  }

  if (pendingMemoReads.length) {
    await Promise.all(pendingMemoReads);
  }

  return results.map((value) => value ?? 0);
}

export async function bumpCacheDomainVersion(
  domain: CacheDomain,
  scopeParts: Array<string | number | boolean | null | undefined> = [],
): Promise<number> {
  if (!redisAvailable) return 0;
  const key = createVersionKey(domain, ...scopeParts);
  const next = await redisIncrement(key);
  const version = next ?? 0;
  setMemoValue(key, version);
  return version;
}

export function clearCacheVersionMemoForTests(): void {
  versionMemo.clear();
}

export function bumpCacheDomainVersionLater(
  domain: CacheDomain,
  scopeParts: Array<string | number | boolean | null | undefined> = [],
): void {
  void bumpCacheDomainVersion(domain, scopeParts).catch((error) => {
    console.warn('[cache] Failed to bump cache version', {
      domain,
      scopeParts,
      error,
    });
  });
}

export function recordCacheMetric(
  domain: CacheDomain,
  event: CacheMetricEvent,
): void {
  const current = cacheMetrics.get(domain) ?? emptyMetrics();
  current[event] += 1;
  cacheMetrics.set(domain, current);
}

export function getCacheMetrics(
  domain?: CacheDomain,
): CacheMetricSnapshot | Record<string, CacheMetricSnapshot> {
  if (domain) {
    return { ...(cacheMetrics.get(domain) ?? emptyMetrics()) };
  }

  return Object.fromEntries(
    Array.from(cacheMetrics.entries()).map(([key, value]) => [
      key,
      { ...value },
    ]),
  );
}

export function logCacheMetric(
  domain: CacheDomain,
  event: CacheMetricEvent,
  key: string,
  meta?: Record<string, unknown>,
): void {
  recordCacheMetric(domain, event);
  logCache(event, key, meta);
}
