import { Redis } from '@upstash/redis';
import { withPerfSpan } from './perf';

const DEFAULT_TIMEOUT_MS = 2_000;
const DEFAULT_JITTER_SECONDS = 30;
const CACHE_DEBUG = process.env.REDIS_CACHE_DEBUG === 'true';

const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

// Create a single shared client if env vars are present.
export const redis =
  redisUrl && redisToken
    ? new Redis({ url: redisUrl, token: redisToken })
    : null;

export const redisAvailable = Boolean(redis);

if (!redisAvailable) {
  console.warn(
    '[redis] Disabled: UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN not set',
  );
}

export function logCache(
  event: 'hit' | 'miss' | 'set' | 'skip' | 'error',
  key: string,
  meta?: Record<string, unknown>,
) {
  if (!CACHE_DEBUG) return;
  const suffix = meta ? ` ${JSON.stringify(meta)}` : '';
  console.info(`[cache:${event}] ${key}${suffix}`);
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  if (!timeoutMs) return promise;

  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`Redis request timed out after ${timeoutMs}ms`)),
        timeoutMs,
      ),
    ),
  ]);
}

function addJitter(
  ttlSeconds: number,
  jitterSeconds = DEFAULT_JITTER_SECONDS,
): number {
  if (ttlSeconds <= 0) return ttlSeconds;
  const jitter = Math.floor(Math.random() * Math.max(1, jitterSeconds));
  return Math.max(1, ttlSeconds + jitter);
}

export async function redisGet<T>(
  key: string,
  options?: { timeoutMs?: number },
): Promise<T | null> {
  if (!redis) return null;
  try {
    const result = await withPerfSpan(
      'redis.get',
      () => withTimeout(redis.get<T>(key), options?.timeoutMs),
      { keys: 1 },
    );
    return (result as T | null | undefined) ?? null;
  } catch (error) {
    console.warn('[redis] get failed', { key, error });
    return null;
  }
}

export async function redisMGet<T extends unknown[]>(
  keys: string[],
  options?: { timeoutMs?: number },
): Promise<T | null> {
  if (!redis || !keys.length) return null;
  try {
    return await withPerfSpan(
      'redis.mget',
      () => withTimeout(redis.mget<T>(...keys), options?.timeoutMs),
      { keys: keys.length },
    );
  } catch (error) {
    console.warn('[redis] mget failed', { keys, error });
    return null;
  }
}

export async function redisSet(
  key: string,
  value: unknown,
  options?: { ttlSeconds?: number; timeoutMs?: number; jitterSeconds?: number },
): Promise<boolean> {
  if (!redis) return false;
  try {
    const ttl = options?.ttlSeconds
      ? addJitter(options.ttlSeconds, options.jitterSeconds)
      : undefined;
    await withPerfSpan(
      'redis.set',
      () =>
        withTimeout(
          redis.set(key, value, ttl ? { ex: ttl } : undefined),
          options?.timeoutMs,
        ),
      { ttlSeconds: ttl },
    );
    return true;
  } catch (error) {
    console.warn('[redis] set failed', { key, error });
    return false;
  }
}

export async function redisIncrement(
  key: string,
  options?: { timeoutMs?: number },
): Promise<number | null> {
  if (!redis) return null;
  try {
    const result = await withPerfSpan(
      'redis.incr',
      () => withTimeout(redis.incr(key), options?.timeoutMs),
      { keys: 1 },
    );
    const parsed = Number(result);
    return Number.isFinite(parsed) ? parsed : null;
  } catch (error) {
    console.warn('[redis] incr failed', { key, error });
    return null;
  }
}

export function redisKey(
  ...parts: Array<string | number | boolean | null | undefined>
): string {
  return parts
    .filter((part) => part !== null && part !== undefined)
    .map((part) => String(part))
    .join(':');
}
