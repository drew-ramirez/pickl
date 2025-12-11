import { Redis } from '@upstash/redis';

const DEFAULT_TIMEOUT_MS = 2_000;
const DEFAULT_JITTER_SECONDS = 30;

// Create a single shared client; Upstash SDK reads UPSTASH_REDIS_REST_URL/TOKEN.
export const redis = (() => {
	try {
		return Redis.fromEnv();
	} catch (error) {
		console.warn('[redis] Client not initialized; missing env vars?', error);
		return null;
	}
})();

export const redisAvailable = Boolean(redis);

function withTimeout<T>(promise: Promise<T>, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
	if (!timeoutMs) return promise;

	return Promise.race([
		promise,
		new Promise<never>((_, reject) =>
			setTimeout(() => reject(new Error(`Redis request timed out after ${timeoutMs}ms`)), timeoutMs)
		)
	]);
}

function addJitter(ttlSeconds: number, jitterSeconds = DEFAULT_JITTER_SECONDS): number {
	if (ttlSeconds <= 0) return ttlSeconds;
	const jitter = Math.floor(Math.random() * Math.max(1, jitterSeconds));
	return Math.max(1, ttlSeconds + jitter);
}

export async function redisGet<T>(
	key: string,
	options?: { timeoutMs?: number }
): Promise<T | null> {
	if (!redis) return null;
	try {
		const result = await withTimeout(redis.get<T>(key), options?.timeoutMs);
		return (result as T | null | undefined) ?? null;
	} catch (error) {
		console.warn('[redis] get failed', { key, error });
		return null;
	}
}

export async function redisSet(
	key: string,
	value: unknown,
	options?: { ttlSeconds?: number; timeoutMs?: number; jitterSeconds?: number }
): Promise<boolean> {
	if (!redis) return false;
	try {
		const ttl = options?.ttlSeconds
			? addJitter(options.ttlSeconds, options.jitterSeconds)
			: undefined;
		await withTimeout(
			redis.set(key, value, ttl ? { ex: ttl } : undefined),
			options?.timeoutMs
		);
		return true;
	} catch (error) {
		console.warn('[redis] set failed', { key, error });
		return false;
	}
}

export function redisKey(...parts: Array<string | number | boolean | null | undefined>): string {
	return parts
		.filter((part) => part !== null && part !== undefined)
		.map((part) => String(part))
		.join(':');
}
