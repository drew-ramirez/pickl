import type { GameScopeFilter } from './mongo/game-query';
import { logCache, redisAvailable, redisGet, redisIncrement, redisKey, redisMGet } from './redis';

const CACHE_PREFIX = 'cache';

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

const emptyMetrics = (): CacheMetricSnapshot => ({
	hit: 0,
	miss: 0,
	set: 0,
	skip: 0,
	error: 0
});

export function normalizeCachePart(value: string | number | boolean | null | undefined): string {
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
	const tournamentStageId = cleanScopeValue(scope?.tournamentStageId ?? undefined);
	const inhouseSeason = cleanScopeValue(scope?.inhouseSeason ?? undefined);

	if (!scopeName && !tournamentId && !tournamentStageId && !inhouseSeason) {
		return 'all';
	}

	return [
		scopeName ? `scope=${normalizeCachePart(scopeName)}` : null,
		tournamentId ? `tournament=${normalizeCachePart(tournamentId)}` : null,
		tournamentStageId ? `stage=${normalizeCachePart(tournamentStageId)}` : null,
		inhouseSeason ? `season=${normalizeCachePart(inhouseSeason)}` : null
	]
		.filter((part): part is string => Boolean(part))
		.join('|');
}

export function createVersionKey(
	domain: CacheDomain,
	...scopeParts: Array<string | number | boolean | null | undefined>
): string {
	return redisKey(CACHE_PREFIX, 'version', domain, ...scopeParts.map(normalizeCachePart));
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
		...parts.map(normalizeCachePart)
	);
}

function parseCacheVersion(value: number | string | null | undefined): number {
	const parsed = Number(value ?? 0);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export async function getCacheDomainVersion(
	domain: CacheDomain,
	scopeParts: Array<string | number | boolean | null | undefined> = []
): Promise<number> {
	if (!redisAvailable) return 0;
	const key = createVersionKey(domain, ...scopeParts);
	const value = await redisGet<number | string>(key);
	return parseCacheVersion(value);
}

export async function getCacheDomainVersions(
	requests: Array<{
		domain: CacheDomain;
		scopeParts?: Array<string | number | boolean | null | undefined>;
	}>
): Promise<number[]> {
	if (!redisAvailable || !requests.length) return requests.map(() => 0);
	const keys = requests.map((request) =>
		createVersionKey(request.domain, ...(request.scopeParts ?? []))
	);
	const values = await redisMGet<Array<number | string | null>>(keys);
	return keys.map((_, index) => parseCacheVersion(values?.[index]));
}

export async function bumpCacheDomainVersion(
	domain: CacheDomain,
	scopeParts: Array<string | number | boolean | null | undefined> = []
): Promise<number> {
	if (!redisAvailable) return 0;
	const key = createVersionKey(domain, ...scopeParts);
	const next = await redisIncrement(key);
	return next ?? 0;
}

export function bumpCacheDomainVersionLater(
	domain: CacheDomain,
	scopeParts: Array<string | number | boolean | null | undefined> = []
): void {
	void bumpCacheDomainVersion(domain, scopeParts).catch((error) => {
		console.warn('[cache] Failed to bump cache version', { domain, scopeParts, error });
	});
}

export function recordCacheMetric(domain: CacheDomain, event: CacheMetricEvent): void {
	const current = cacheMetrics.get(domain) ?? emptyMetrics();
	current[event] += 1;
	cacheMetrics.set(domain, current);
}

export function getCacheMetrics(
	domain?: CacheDomain
): CacheMetricSnapshot | Record<string, CacheMetricSnapshot> {
	if (domain) {
		return { ...(cacheMetrics.get(domain) ?? emptyMetrics()) };
	}

	return Object.fromEntries(
		Array.from(cacheMetrics.entries()).map(([key, value]) => [key, { ...value }])
	);
}

export function logCacheMetric(
	domain: CacheDomain,
	event: CacheMetricEvent,
	key: string,
	meta?: Record<string, unknown>
): void {
	recordCacheMetric(domain, event);
	logCache(event, key, meta);
}
