import { redisGet, redisKey, redisSet } from './redis';

const DEFAULT_MEMORY_TTL_MS = 60 * 60 * 1000;
const DEFAULT_REDIS_TTL_SECONDS = 24 * 60 * 60;
const DEFAULT_REDIS_TIMEOUT_MS = 700;
const DEFAULT_REDIS_JITTER_SECONDS = 10 * 60;

type CacheEntry<T> =
  | {
      kind: 'value';
      value: T;
      expiresAt: number;
    }
  | {
      kind: 'pending';
      pending: Promise<T>;
      expiresAt: number;
    };

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function riotCdragonCacheKey(
  ...parts: Array<string | number | boolean | null | undefined>
): string {
  return redisKey('riot', 'cdragon', ...parts);
}

export async function loadCachedRiotJson<T>(
  key: string,
  loader: () => Promise<T>,
  options: {
    memoryTtlMs?: number;
    redisTtlSeconds?: number;
    redisTimeoutMs?: number;
    redisJitterSeconds?: number;
  } = {},
): Promise<T> {
  const now = Date.now();
  const memoryTtlMs = options.memoryTtlMs ?? DEFAULT_MEMORY_TTL_MS;
  const existing = memoryCache.get(key) as CacheEntry<T> | undefined;

  if (existing && existing.expiresAt > now) {
    if (existing.kind === 'value') return existing.value;
    return existing.pending;
  }

  if (existing) memoryCache.delete(key);

  const pending = (async () => {
    const redisCached = await redisGet<T>(key, {
      timeoutMs: options.redisTimeoutMs ?? DEFAULT_REDIS_TIMEOUT_MS,
    });

    if (redisCached) return redisCached;

    const loaded = await loader();
    void redisSet(key, loaded, {
      ttlSeconds: options.redisTtlSeconds ?? DEFAULT_REDIS_TTL_SECONDS,
      timeoutMs: options.redisTimeoutMs ?? DEFAULT_REDIS_TIMEOUT_MS,
      jitterSeconds: options.redisJitterSeconds ?? DEFAULT_REDIS_JITTER_SECONDS,
    }).catch((error) => {
      console.warn('[riot-cdragon-cache] Failed to set redis cache', {
        key,
        error,
      });
    });
    return loaded;
  })();

  memoryCache.set(key, {
    kind: 'pending',
    pending,
    expiresAt: now + memoryTtlMs,
  });

  try {
    const value = await pending;
    memoryCache.set(key, {
      kind: 'value',
      value,
      expiresAt: Date.now() + memoryTtlMs,
    });
    return value;
  } catch (error) {
    const current = memoryCache.get(key);
    if (current?.kind === 'pending' && current.pending === pending) {
      memoryCache.delete(key);
    }
    throw error;
  }
}
