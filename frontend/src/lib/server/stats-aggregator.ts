import {
	formatDuration,
	formatNumber,
	formatPercent,
	parseKda,
	teamTagFromRaw,
	type ChampionAnalyticsEntry,
	type ChampionDetail,
	type LoadedGame,
	type MatchTimelineEntry,
	type PlayerDetail,
	type PlayerHighlight,
	type StatsPageData,
	type StatsScopeFilter,
	type TeamSummary,
	type OverviewMetric
} from './stats/types';
import {
	average,
	createChampionAccumulator,
	createPlayerAccumulator,
	createTeamAccumulator,
	determineWinningTeamIndices
} from './stats/compute-utils';
import { getStatsSnapshot, saveStatsSnapshot } from './mongo/stats-snapshots-repository';
import type {
	ChampionAccumulator,
	PlayerAccumulator,
	TeamAccumulator
} from './stats/internal-types';
import { loadGames, sortGames } from './stats/loaders';
import { redisAvailable, redisGet, redisSet } from './redis';
import { hasMongoConfiguration } from './mongo/client';
import { listPickupSeasonCounts } from './mongo/games-repository';
import {
	createVersionedRedisKey,
	getCacheDomainVersion,
	getCacheDomainVersions,
	logCacheMetric,
	normalizeCachePart,
	normalizeScopeKey
} from './cache';
import { withPerfSpan } from './perf';
import { loadCollectionPlayerIdentityResolver } from './collection-players/identity-resolver';
export type {
	ChampionAnalyticsEntry,
	ChampionDetail,
	PlayerDetail,
	StatsPageData,
	StatsScopeFilter
} from './stats/types';

const STATS_CACHE_TTL_MS = 30_000;
const PICKUP_SEASONS_CACHE_TTL_MS = 60_000;
const STATS_SNAPSHOT_TTL_MS = 5 * 60 * 1000;
const STATS_REDIS_TTL_SECONDS = 10 * 60;

type CacheKey = string;
type PickupSeason = NonNullable<StatsPageData['pickupSeasons']>[number];
export type StatsSection =
	| 'overview'
	| 'teams'
	| 'playerHighlights'
	| 'players'
	| 'championAnalytics'
	| 'champions'
	| 'timeline'
	| 'pickupSeasons'
	| 'sourceSummary';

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
const pickupSeasonsCache = new Map<string, { data: PickupSeason[]; expiresAt: number }>();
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
	'sourceSummary'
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
	isFullStats: boolean;
} {
	if (!sections?.length) {
		return {
			sections: FULL_STATS_SECTIONS,
			cacheSegment: 'full',
			isFullStats: true
		};
	}

	const uniqueSections = Array.from(new Set(sections)).sort();
	return {
		sections: uniqueSections,
		cacheSegment: `sections:${uniqueSections.join(',')}`,
		isFullStats: false
	};
}

function createStatsCacheKey(
	collectionId?: string,
	scope?: StatsScopeFilter,
	cacheSegment = 'full',
	version: number | string = 0
): CacheKey {
	return `${version}::${normalizeCollectionId(collectionId)}::${createScopeCacheKey(scope)}::${cacheSegment}`;
}

function createStatsSnapshotScopeKey(
	scopeKey: string,
	cacheSegment: string,
	version: number | string
): string {
	return [
		`scope=${scopeKey}`,
		`section=${normalizeCachePart(cacheSegment)}`,
		`version=${normalizeCachePart(version)}`
	].join('|');
}

function isCacheActive(): boolean {
	return STATS_CACHE_TTL_MS > 0;
}

function prunePendingPromises(predicate: (key: CacheKey) => boolean): void {
	for (const key of statsCachePromises.keys()) {
		if (predicate(key)) {
			statsCachePromises.delete(key);
		}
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
		if (keyCollection === normalizedCollectionId) {
			pickupSeasonsCache.delete(key);
		}
	}
	for (const key of pickupSeasonsPromises.keys()) {
		const [, keyCollection] = key.split('::');
		if (keyCollection === normalizedCollectionId) {
			pickupSeasonsPromises.delete(key);
		}
	}
}

export function invalidateStatsCache(
	options: { collectionId?: string; scope?: StatsScopeFilter } = {}
): void {
	const hasStatsCache = statsCache.size > 0 || statsCachePromises.size > 0;
	const hasPickupSeasonsCache = pickupSeasonsCache.size > 0 || pickupSeasonsPromises.size > 0;
	if (!hasStatsCache && !hasPickupSeasonsCache) return;

	const normalizedCollection = options.collectionId
		? normalizeCollectionId(options.collectionId)
		: undefined;
	const scopeKey = options.scope ? createScopeCacheKey(options.scope) : undefined;

	if (!normalizedCollection && !scopeKey) {
		statsCache.clear();
		statsCachePromises.clear();
		invalidatePickupSeasonsCache();
		return;
	}

	if (options.collectionId) {
		invalidatePickupSeasonsCache(options.collectionId);
	}

	for (const [key, entry] of statsCache.entries()) {
		const matchesCollection = normalizedCollection
			? entry.collectionId === normalizedCollection
			: true;
		const matchesScope = scopeKey ? entry.scopeKey === scopeKey : true;
		if (matchesCollection && matchesScope) {
			statsCache.delete(key);
		}
	}

	prunePendingPromises((key) => {
		const [, keyCollection, keyScope] = key.split('::');
		const matchesCollection = normalizedCollection ? keyCollection === normalizedCollection : true;
		const matchesScope = scopeKey ? keyScope === scopeKey : true;
		return matchesCollection && matchesScope;
	});
}

export async function loadPickupSeasons(collectionId?: string): Promise<PickupSeason[]> {
	const normalizedCollectionId = normalizeCollectionId(collectionId);
	const cacheVersion = await getCacheDomainVersion('games', [normalizedCollectionId]);
	const cacheKey = `${cacheVersion}::${normalizedCollectionId}`;
	const cached = pickupSeasonsCache.get(cacheKey);
	if (cached && cached.expiresAt > Date.now()) {
		return cached.data;
	}

	const pending = pickupSeasonsPromises.get(cacheKey);
	if (pending) {
		return pending;
	}

	const promise = withPerfSpan(
		'stats.pickupSeasons.compute',
		() => buildPickupSeasons(collectionId),
		{ collectionId: normalizedCollectionId }
	);
	pickupSeasonsPromises.set(cacheKey, promise);

	try {
		const data = await promise;
		pickupSeasonsCache.set(cacheKey, {
			data,
			expiresAt: Date.now() + PICKUP_SEASONS_CACHE_TTL_MS
		});
		return data;
	} finally {
		pickupSeasonsPromises.delete(cacheKey);
	}
}

async function buildPickupSeasons(collectionId?: string): Promise<PickupSeason[]> {
	if (hasMongoConfiguration()) {
		try {
			const mongoSeasons = await listPickupSeasonCounts(collectionId);
			if (mongoSeasons.length) {
				return mongoSeasons;
			}
		} catch (error) {
			console.warn('[stats-aggregator] Failed to load pickup seasons from MongoDB:', error);
		}
	}

	const games = await loadGames(collectionId, { scope: 'pickup' });
	const pickupSeasonCounts = new Map<string, number>();

	for (const game of games) {
		const season = deriveSeasonFromDate(game.meta.date);
		if (season) {
			pickupSeasonCounts.set(season, (pickupSeasonCounts.get(season) ?? 0) + 1);
		}
	}

	return Array.from(pickupSeasonCounts.entries())
		.map(([id, games]) => ({ id, label: id, games }))
		.sort((a, b) => b.id.localeCompare(a.id));
}

function buildOverview(
	totalGames: number,
	totalDurationSeconds: number,
	teamKdaValues: number[],
	killDifferentials: number[]
): OverviewMetric[] {
	const overview: OverviewMetric[] = [
		{
			label: 'Games Played',
			value: `${totalGames}`,
			change: null,
			accent: ACCENT_CLASSES[0]
		}
	];

	if (totalGames > 0) {
		overview.push(
			{
				label: 'Average Game Length',
				value: formatDuration(totalDurationSeconds / totalGames),
				change: null,
				accent: ACCENT_CLASSES[1]
			},
			{
				label: 'Average Team KDA',
				value: formatNumber(average(teamKdaValues), { decimals: 1 }),
				change: null,
				accent: ACCENT_CLASSES[2]
			},
			{
				label: 'Average Kill Spread',
				value: formatNumber(average(killDifferentials), { decimals: 1 }),
				change: null,
				accent: ACCENT_CLASSES[3]
			}
		);
	}

	return overview;
}

function buildPlayerHighlights(
	playerAccumulators: Map<string, PlayerAccumulator>,
	scope?: StatsScopeFilter
): PlayerHighlight[] {
	// Loosen the threshold for tournament-scoped views, stricter for all/inhouses.
	const isTournamentScope =
		scope?.scope === 'tournament' ||
		(scope?.scope && scope.scope.toLowerCase().startsWith('tournament'));
	const MIN_HIGHLIGHT_GAMES = isTournamentScope ? 3 : 10;

	return Array.from(playerAccumulators.values())
		.map((player) => {
			const gamesPlayed = Math.max(1, player.games);
			const durationMinutes = player.totalDurationSeconds / 60;
			const csPerMinute = durationMinutes > 0 ? player.totalCs / durationMinutes : 0;
			const averageDamageShare =
				player.damageShareSamples > 0 ? player.damageShareSum / player.damageShareSamples : 0;
			const kdaNumeric =
				player.deaths === 0
					? player.kills + player.assists
					: (player.kills + player.assists) / Math.max(1, player.deaths);
			const winRateValue = player.wins / gamesPlayed;
			const performanceScore = kdaNumeric * 0.6 + averageDamageShare * 2 + winRateValue;
			const signatureChampion =
				Array.from(player.championCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '--';

			return {
				name: player.name,
				team: Array.from(player.teams).join(', '),
				games: player.games,
				kda: player.deaths === 0 ? 'Perfect' : kdaNumeric.toFixed(1),
				kdaNumeric,
				performanceScore,
				winRate: formatPercent(player.wins / gamesPlayed),
				damageShare: formatPercent(averageDamageShare),
				csPerMin: csPerMinute.toFixed(1),
				wardsPlaced: (player.totalWardsPlaced / gamesPlayed).toFixed(1),
				signature: signatureChampion,
				damagePerGame: formatNumber(player.totalDamageToChamps / gamesPlayed, {
					decimals: 0,
					compact: true
				})
			};
		})
		.filter((player) => player.games >= MIN_HIGHLIGHT_GAMES)
		.sort(
			(a, b) =>
				(b.performanceScore ?? 0) - (a.performanceScore ?? 0) ||
				(b.kdaNumeric ?? 0) - (a.kdaNumeric ?? 0)
		)
		.slice(0, 6)
		.map(({ kdaNumeric, performanceScore, ...rest }) => rest);
}

function buildPlayerDetails(playerAccumulators: Map<string, PlayerAccumulator>): PlayerDetail[] {
	const playerStats = Array.from(playerAccumulators.values()).map((player) => {
		const games = Math.max(1, player.games);
		const wins = player.wins;
		const losses = Math.max(0, player.games - wins);
		const averageDurationSeconds = player.totalDurationSeconds / games;
		const minutesPlayed = player.totalDurationSeconds / 60;
		const csPerMinValue = minutesPlayed > 0 ? player.totalCs / minutesPlayed : 0;
		const damagePerMinValue = minutesPlayed > 0 ? player.totalDamageToChamps / minutesPlayed : 0;
		const goldPerMinValue = minutesPlayed > 0 ? player.goldEarned / minutesPlayed : 0;
		const visionScorePerGameValue = player.totalVisionScore / games;
		const wardsPerGameValue = player.totalWardsPlaced / games;
		const damageShareValue =
			player.damageShareSamples > 0 ? player.damageShareSum / player.damageShareSamples : 0;
		const kdaValue =
			player.deaths === 0
				? Number.POSITIVE_INFINITY
				: (player.kills + player.assists) / Math.max(1, player.deaths);
		const signatureChampion =
			Array.from(player.championCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '--';

		return {
			name: player.name,
			teams: Array.from(player.teams).join(', '),
			games: player.games,
			wins,
			losses,
			winRateValue: wins / games,
			kdaValue,
			averageDurationSeconds,
			csPerMinValue,
			damagePerMinValue,
			goldPerMinValue,
			damageShareValue,
			visionScorePerGameValue,
			wardsPerGameValue,
			signatureChampion
		};
	});

	return playerStats
		.slice()
		.sort((a, b) => b.wins - a.wins || b.damagePerMinValue - a.damagePerMinValue)
		.map((player) => ({
			name: player.name,
			teams: player.teams,
			games: player.games,
			wins: player.wins,
			losses: player.losses,
			winRate: formatPercent(player.winRateValue),
			kda: player.kdaValue === Number.POSITIVE_INFINITY ? 'Perfect' : player.kdaValue.toFixed(1),
			averageGameTime: formatDuration(player.averageDurationSeconds),
			csPerMin: player.csPerMinValue.toFixed(1),
			damagePerMin: formatNumber(player.damagePerMinValue, { decimals: 0 }),
			goldPerMin: formatNumber(player.goldPerMinValue, { decimals: 0 }),
			damageShare: formatPercent(player.damageShareValue),
			visionScorePerGame: player.visionScorePerGameValue.toFixed(1),
			wardsPerGame: player.wardsPerGameValue.toFixed(1),
			signatureChampion: player.signatureChampion
		}));
}

function buildChampionStats(
	championAccumulators: Map<string, ChampionAccumulator>,
	totalPickOccurrences: number,
	totalGames: number
): { championAnalytics: ChampionAnalyticsEntry[]; championDetails: ChampionDetail[] } {
	const championStats = Array.from(championAccumulators.values()).map((champion) => {
		const pickRateValue = totalPickOccurrences > 0 ? champion.picks / totalPickOccurrences : 0;
		const banRateValue = totalGames > 0 ? champion.bans / totalGames : 0;
		const presenceValue = totalGames > 0 ? (champion.picks + champion.bans) / totalGames : 0;
		const winRateValue = champion.picks > 0 ? champion.wins / champion.picks : 0;
		const losses = Math.max(0, champion.picks - champion.wins);
		const averageDurationSeconds =
			champion.picks > 0 ? champion.totalDurationSeconds / champion.picks : 0;
		const minutesPlayed = champion.totalDurationSeconds / 60;
		const csPerMinValue = minutesPlayed > 0 ? champion.totalCs / minutesPlayed : 0;
		const damagePerMinValue = minutesPlayed > 0 ? champion.totalDamageToChamps / minutesPlayed : 0;
		const goldPerMinValue = minutesPlayed > 0 ? champion.totalGold / minutesPlayed : 0;
		const kdaValue =
			champion.deaths === 0
				? Number.POSITIVE_INFINITY
				: (champion.kills + champion.assists) / Math.max(1, champion.deaths);

		return {
			champion: champion.champion,
			picks: champion.picks,
			bans: champion.bans,
			wins: champion.wins,
			losses,
			pickRateValue,
			banRateValue,
			presenceValue,
			winRateValue,
			kdaValue,
			averageDurationSeconds,
			csPerMinValue,
			damagePerMinValue,
			goldPerMinValue
		};
	});

	const championAnalytics: ChampionAnalyticsEntry[] = championStats
		.slice()
		.sort((a, b) => b.presenceValue - a.presenceValue || b.picks - a.picks)
		.slice(0, 10)
		.map((champion) => {
			const hot =
				champion.winRateValue >= 0.6 ||
				champion.presenceValue >= 0.5 ||
				champion.pickRateValue >= 0.12 ||
				champion.banRateValue >= 0.25;

			return {
				champion: champion.champion,
				pickRate: formatPercent(champion.pickRateValue),
				banRate: formatPercent(champion.banRateValue),
				winRate: champion.picks > 0 ? formatPercent(champion.winRateValue) : '--',
				presence: formatPercent(champion.presenceValue),
				games: champion.picks,
				primaryRole: '--',
				hot
			};
		});

	const championDetails: ChampionDetail[] = championStats
		.slice()
		.sort((a, b) => b.presenceValue - a.presenceValue || b.picks - a.picks)
		.map((champion) => ({
			champion: champion.champion,
			picks: champion.picks,
			bans: champion.bans,
			presence: formatPercent(champion.presenceValue),
			presenceValue: champion.presenceValue,
			wins: champion.wins,
			losses: champion.losses,
			winRate: champion.picks > 0 ? formatPercent(champion.winRateValue) : '--',
			kda:
				champion.kdaValue === Number.POSITIVE_INFINITY ? 'Perfect' : champion.kdaValue.toFixed(1),
			averageGameTime: formatDuration(champion.averageDurationSeconds),
			csPerMin: champion.csPerMinValue.toFixed(1),
			damagePerMin: formatNumber(champion.damagePerMinValue, { decimals: 0 }),
			goldPerMin: formatNumber(champion.goldPerMinValue, { decimals: 0 })
		}));

	return { championAnalytics, championDetails };
}

function objectiveValueAt(values: ReadonlyArray<unknown> | null, index: number): number {
	if (!values) return 0;
	const value = Number(values[index] ?? 0);
	return Number.isFinite(value) ? value : 0;
}

function buildTeamSummaries(teamAccumulators: Map<string, TeamAccumulator>): TeamSummary[] {
	return Array.from(teamAccumulators.values())
		.map((team) => {
			const gamesPlayed = Math.max(1, team.games);
			const losses = Math.max(0, team.games - team.wins);
			const kdaValue = (team.kills + team.assists) / Math.max(1, team.deaths);
			const avgGold = team.gold / gamesPlayed;
			const avgDamage = team.totalDamageToChamps / gamesPlayed;
			const towersPerGame = team.towers / gamesPlayed;
			const objectiveGames = team.objectiveGames > 0 ? team.objectiveGames : 0;

			const rosterStats = Array.from(team.playerContributions.values())
				.map((contribution) => {
					const gamesPlayed = Math.max(1, contribution.games);
					const avgShare =
						contribution.games > 0 ? contribution.damageShareSum / contribution.games : 0;
					const kdaNumeric =
						contribution.deaths === 0
							? contribution.kills + contribution.assists
							: (contribution.kills + contribution.assists) / Math.max(1, contribution.deaths);
					const kdaLabel = contribution.deaths === 0 ? 'Perfect' : kdaNumeric.toFixed(1);
					const signatureChampion =
						Array.from(contribution.championCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
						'--';

					return {
						name: contribution.name,
						avgShare,
						kdaNumeric,
						games: contribution.games,
						damageShare: formatPercent(avgShare),
						kdaLabel,
						signatureChampion,
						damagePerGame: formatNumber(contribution.damage / gamesPlayed, {
							decimals: 0,
							compact: true
						}),
						objectiveDamagePerGame: formatNumber(contribution.objectiveDamage / gamesPlayed, {
							decimals: 0,
							compact: true
						}),
						visionScorePerGame: (contribution.visionScore / gamesPlayed).toFixed(1),
						wardsPerGame: (contribution.wardsPlaced / gamesPlayed).toFixed(1),
						note: `Damage share ${formatPercent(avgShare)} | ${
							kdaLabel === 'Perfect' ? 'Perfect KDA' : `KDA ${kdaLabel}`
						}`
					};
				})
				.sort((a, b) => b.avgShare - a.avgShare || b.kdaNumeric - a.kdaNumeric);

			const roster = rosterStats.map(
				({
					name,
					games,
					damageShare,
					kdaLabel,
					damagePerGame,
					objectiveDamagePerGame,
					visionScorePerGame,
					wardsPerGame,
					signatureChampion
				}) => ({
					name,
					games,
					damageShare,
					kda: kdaLabel,
					damagePerGame,
					objectiveDamagePerGame,
					visionScorePerGame,
					wardsPerGame,
					signatureChampion
				})
			);

			const topPerformers = rosterStats
				.slice(0, 5)
				.map(({ name, note, damageShare, kdaLabel, games }) => ({
					name,
					note,
					damageShare,
					kda: kdaLabel,
					games
				}));

			return {
				name: team.name,
				displayName: team.displayName,
				shortName: team.shortName,
				record: `${team.wins}-${losses}`,
				winRate: formatPercent(team.wins / Math.max(1, team.games)),
				kda: kdaValue.toFixed(1),
				avgGold: `${formatNumber(avgGold, { decimals: 1, compact: true })} gold`,
				damagePerGame: `${formatNumber(avgDamage, { decimals: 1, compact: true })} dmg`,
				towersPerGame: `${towersPerGame.toFixed(1)} towers/game`,
				killsPerGame: `${(team.kills / gamesPlayed).toFixed(1)} kills/game`,
				deathsPerGame: `${(team.deaths / gamesPlayed).toFixed(1)} deaths/game`,
				objectiveDamagePerGame: `${formatNumber(team.totalDamageToObjectives / gamesPlayed, {
					decimals: 1,
					compact: true
				})} obj dmg`,
				visionScorePerGame: `${(team.totalVisionScore / gamesPlayed).toFixed(1)} vision/game`,
				wardsPerGame: `${(team.totalWardsPlaced / gamesPlayed).toFixed(1)} wards/game`,
				dragonsPerGame:
					objectiveGames > 0
						? `${(team.dragons / objectiveGames).toFixed(1)} dragons/game`
						: undefined,
				baronsPerGame:
					objectiveGames > 0
						? `${(team.barons / objectiveGames).toFixed(1)} barons/game`
						: undefined,
				objectiveControlPerGame:
					objectiveGames > 0
						? `${(team.objectiveControl / objectiveGames).toFixed(1)} obj/game`
						: undefined,
				firstBloodRate:
					team.firstBloodGames > 0
						? formatPercent(team.firstBloods / team.firstBloodGames)
						: undefined,
				roster,
				topPerformers
			};
		})
		.sort((a, b) => Number.parseFloat(b.winRate) - Number.parseFloat(a.winRate));
}

const ACCENT_CLASSES = [
	'bg-emerald-500/20 text-emerald-200',
	'bg-sky-500/20 text-sky-200',
	'bg-pink-500/20 text-pink-200',
	'bg-amber-500/20 text-amber-200'
] as const;

const DEFAULT_OVERVIEW: OverviewMetric[] = [
	{
		label: 'Games Played',
		value: '0',
		accent: ACCENT_CLASSES[0],
		change: null
	}
];

export async function loadStats(
	collectionId?: string,
	scope?: StatsScopeFilter,
	options: LoadStatsOptions = {}
): Promise<StatsPageData> {
	const sectionConfig = normalizeStatsSections(options.sections);
	const useCache = isCacheActive();
	const normalizedCollectionId = normalizeCollectionId(collectionId);
	const scopeKey = createScopeCacheKey(scope);
	const [gamesVersion, collectionVersion] = await getCacheDomainVersions([
		{ domain: 'games', scopeParts: [normalizedCollectionId] },
		{ domain: 'collection', scopeParts: [normalizedCollectionId] }
	]);
	const cacheVersion = `${gamesVersion}.${collectionVersion}`;
	const cacheKey = createStatsCacheKey(
		collectionId,
		scope,
		sectionConfig.cacheSegment,
		cacheVersion
	);
	const snapshotScopeKey = createStatsSnapshotScopeKey(
		scopeKey,
		sectionConfig.cacheSegment,
		cacheVersion
	);
	const redisCacheKey = createVersionedRedisKey(
		'stats',
		cacheVersion,
		normalizedCollectionId,
		scopeKey,
		sectionConfig.cacheSegment
	);
	const forceRecompute = options.forceRecompute === true;

	if (useCache && !forceRecompute) {
		const cached = statsCache.get(cacheKey);
		if (cached && cached.expiresAt > Date.now()) {
			return cached.data;
		}

		const pending = statsCachePromises.get(cacheKey);
		if (pending) {
			return pending;
		}
	}

	// External Redis cache (shared across processes)
	if (!forceRecompute && redisAvailable) {
		const redisCached = await redisGet<StatsPageData>(redisCacheKey).catch(() => null);
		if (redisCached) {
			logCacheMetric('stats', 'hit', redisCacheKey);
			if (useCache) {
				statsCache.set(cacheKey, {
					data: redisCached,
					expiresAt: Date.now() + STATS_CACHE_TTL_MS,
					collectionId: normalizedCollectionId,
					scopeKey
				});
			}
			return redisCached;
		}
		logCacheMetric('stats', 'miss', redisCacheKey);
	}

	// Try persistent snapshot before computing
	if (!forceRecompute) {
		const snapshot = await withPerfSpan(
			'stats.snapshot.get',
			() => getStatsSnapshot(normalizedCollectionId, snapshotScopeKey).catch(() => null),
			{
				collectionId: normalizedCollectionId,
				scope: scopeKey,
				section: sectionConfig.cacheSegment
			}
		);
		if (snapshot && (!snapshot.expiresAt || snapshot.expiresAt.getTime() > Date.now())) {
			if (useCache) {
				statsCache.set(cacheKey, {
					data: snapshot.data,
					expiresAt: Date.now() + STATS_CACHE_TTL_MS,
					collectionId: normalizedCollectionId,
					scopeKey
				});
			}
			return snapshot.data;
		}
	}

	const computePromise = withPerfSpan(
		'stats.compute',
		() => buildStats(collectionId, scope, sectionConfig.sections),
		{
			collectionId: normalizedCollectionId,
			scope: scopeKey,
			section: sectionConfig.cacheSegment
		}
	);

	if (useCache) {
		statsCachePromises.set(cacheKey, computePromise);
	}

	try {
		const result = await computePromise;

		// Persist snapshot for cross-process caching
		void saveStatsSnapshot({
			collectionId: normalizedCollectionId,
			scopeKey: snapshotScopeKey,
			data: result,
			ttlMs: STATS_SNAPSHOT_TTL_MS
		}).catch((err) => {
			console.warn('[stats-aggregator] Failed to save stats snapshot', err);
		});

		// Store in Redis (best-effort)
		if (redisAvailable) {
			void redisSet(redisCacheKey, result, { ttlSeconds: STATS_REDIS_TTL_SECONDS }).catch((err) => {
				console.warn('[stats-aggregator] Failed to set redis cache', err);
			});
			logCacheMetric('stats', 'set', redisCacheKey, {
				ttlSeconds: STATS_REDIS_TTL_SECONDS,
				sections: sectionConfig.cacheSegment
			});
		}

		if (useCache) {
			statsCache.set(cacheKey, {
				data: result,
				expiresAt: Date.now() + STATS_CACHE_TTL_MS,
				collectionId: normalizedCollectionId,
				scopeKey
			});
		}

		return result;
	} finally {
		if (useCache) {
			statsCachePromises.delete(cacheKey);
		}
	}
}

async function buildStats(
	collectionId?: string,
	scope?: StatsScopeFilter,
	requestedSections: readonly StatsSection[] = FULL_STATS_SECTIONS
): Promise<StatsPageData> {
	const sections = new Set(requestedSections);
	const needsOverview = sections.has('overview');
	const needsTeamSummaries = sections.has('teams');
	const needsPlayerHighlights = sections.has('playerHighlights');
	const needsPlayerDetails = sections.has('players');
	const needsChampionAnalytics = sections.has('championAnalytics');
	const needsChampionDetails = sections.has('champions');
	const needsMatchTimeline = sections.has('timeline');
	const needsPickupSeasons = sections.has('pickupSeasons');
	const needsSourceSummary = sections.has('sourceSummary');
	const needsPlayerAccumulators = needsPlayerHighlights || needsPlayerDetails;
	const needsChampionAccumulators = needsChampionAnalytics || needsChampionDetails;
	const needsWinningTeams =
		needsTeamSummaries || needsPlayerAccumulators || needsChampionAccumulators;

	const games = await loadGames(collectionId, scope);
	const fallbackCollectionId = collectionId ?? 'default';
	const useTournamentLabels = scope?.scope === 'tournament';

	if (!games.length) {
		const emptyData: StatsPageData = {
			overviewMetrics: needsOverview ? DEFAULT_OVERVIEW : [],
			teamSummaries: [],
			playerHighlights: [],
			championAnalytics: [],
			championDetails: [],
			playerDetails: [],
			matchTimeline: [],
			totalGames: 0,
			lastUpdated: null,
			pickupSeasons: []
		};

		if (needsSourceSummary) {
			emptyData.sourceSummary = {
				collectionId: fallbackCollectionId,
				pickupGames: 0,
				tournamentGames: 0,
				total: 0,
				tournamentsByStage: []
			};
		}

		return emptyData;
	}

	const totalGames = games.length;
	const resolvedCollectionId = collectionId ?? games[0]?.collectionId ?? 'default';
	const playerIdentityResolver =
		needsTeamSummaries || needsPlayerAccumulators
			? await loadCollectionPlayerIdentityResolver(resolvedCollectionId)
			: null;
	let sourceSummary: StatsPageData['sourceSummary'];
	const stageCounts = new Map<
		string,
		{
			tournamentId: string | null;
			stageId: string | null;
			games: number;
		}
	>();
	const pickupSeasonCounts = new Map<string, number>();

	if (needsSourceSummary) {
		sourceSummary = {
			collectionId: resolvedCollectionId,
			pickupGames: 0,
			tournamentGames: 0,
			total: totalGames,
			tournamentsByStage: []
		};
	}

	if (needsSourceSummary || needsPickupSeasons) {
		for (const game of games) {
			if (game.scope === 'tournament') {
				if (sourceSummary) {
					sourceSummary.tournamentGames += 1;
					const stageKey = `${game.tournamentId ?? 'unknown'}::${game.tournamentStageId ?? 'default'}`;
					const entry = stageCounts.get(stageKey);
					if (entry) {
						entry.games += 1;
					} else {
						stageCounts.set(stageKey, {
							tournamentId: game.tournamentId ?? null,
							stageId: game.tournamentStageId ?? null,
							games: 1
						});
					}
				}
			} else {
				if (sourceSummary) {
					sourceSummary.pickupGames += 1;
				}
				if (needsPickupSeasons) {
					const season = deriveSeasonFromDate(game.meta.date);
					if (season) {
						pickupSeasonCounts.set(season, (pickupSeasonCounts.get(season) ?? 0) + 1);
					}
				}
			}
		}

		if (sourceSummary) {
			sourceSummary.tournamentsByStage = Array.from(stageCounts.values()).sort((a, b) => {
				const tournamentCompare = (a.tournamentId ?? '').localeCompare(b.tournamentId ?? '');
				if (tournamentCompare !== 0) return tournamentCompare;
				return (a.stageId ?? '').localeCompare(b.stageId ?? '');
			});
		}
	}

	let totalDurationSeconds = 0;
	const teamKdaValues: number[] = [];
	const killDifferentials: number[] = [];

	const playerAccumulators = new Map<string, PlayerAccumulator>();
	const championAccumulators = new Map<string, ChampionAccumulator>();
	const teamAccumulators = new Map<string, TeamAccumulator>();

	let totalPickOccurrences = 0;

	const matchTimeline: MatchTimelineEntry[] = [];

	for (const game of games) {
		const isTournamentContext = game.scope === 'tournament';
		const allowCustomLabels = useTournamentLabels && isTournamentContext;
		const winningTeams = needsWinningTeams
			? determineWinningTeamIndices(game.teams.map((team) => team.team_gold_earned_display ?? 0))
			: new Set<number>();
		const teamKills =
			needsOverview || needsMatchTimeline
				? game.teams.map((team) => team.kills_deaths_assists?.[0] ?? 0)
				: [];
		const firstBloodTeamIndex = needsTeamSummaries
			? game.teams.findIndex((team) =>
					(Array.isArray(team.players) ? team.players : []).some(
						(player) =>
							player.combat?.first_blood === true ||
							player.misc?.first_blood === true ||
							player.misc?.firstblood === true
					)
				)
			: -1;
		const hasRecordedFirstBlood = needsTeamSummaries && firstBloodTeamIndex >= 0;

		if (needsOverview) {
			totalDurationSeconds += game.durationSeconds;

			if (teamKills.length >= 2) {
				const [first, second] = teamKills;
				killDifferentials.push(Math.abs(first - second));
			}
		}

		game.teams.forEach((team, index) => {
			const [kills, deaths, assists] = team.kills_deaths_assists ?? [0, 0, 0];

			if (needsOverview) {
				const kda = (Number(kills) + Number(assists ?? 0)) / Math.max(1, Number(deaths ?? 0));
				if (Number.isFinite(kda)) {
					teamKdaValues.push(kda);
				}
			}

			const teamPlayers = Array.isArray(team.players) ? team.players : [];
			const teamDamageTotal =
				needsTeamSummaries || needsPlayerAccumulators
					? teamPlayers.reduce(
							(sum, player) => sum + (player.damage_dealt?.total_to_champions ?? 0),
							0
						)
					: 0;
			let teamAccumulator: TeamAccumulator | null = null;

			if (needsTeamSummaries) {
				const teamObjectiveDamage = teamPlayers.reduce(
					(sum, player) => sum + (player.damage_dealt?.total_damage_to_objectives ?? 0),
					0
				);
				const teamVisionScore = teamPlayers.reduce(
					(sum, player) => sum + (player.vision?.vision_score ?? 0),
					0
				);
				const teamWardsPlaced = teamPlayers.reduce(
					(sum, player) => sum + (player.vision?.wards_placed ?? 0),
					0
				);
				const objectiveCounts = Array.isArray(team.objectives_from_scoreboard_order)
					? team.objectives_from_scoreboard_order
					: null;
				const baseName = team.name ?? `Team ${index + 1}`;
				const displayName =
					allowCustomLabels &&
					typeof team.displayName === 'string' &&
					team.displayName.trim().length
						? team.displayName.trim()
						: undefined;
				const shortName =
					allowCustomLabels && typeof team.shortName === 'string' && team.shortName.trim().length
						? team.shortName.trim()
						: undefined;
				// Only group by display/short name when the current view is tournament-only.
				const teamName = allowCustomLabels ? (displayName ?? shortName ?? baseName) : baseName;

				teamAccumulator =
					teamAccumulators.get(teamName) ??
					teamAccumulators.set(teamName, createTeamAccumulator(teamName)).get(teamName)!;

				// Preserve the first non-empty display/short name we encounter for this team bucket.
				if (allowCustomLabels && !teamAccumulator.displayName && displayName) {
					teamAccumulator.displayName = displayName;
				}
				if (allowCustomLabels && !teamAccumulator.shortName && shortName) {
					teamAccumulator.shortName = shortName;
				}

				teamAccumulator.games += 1;
				if (winningTeams.has(index)) {
					teamAccumulator.wins += 1;
				}
				teamAccumulator.kills += Number(kills ?? 0);
				teamAccumulator.deaths += Number(deaths ?? 0);
				teamAccumulator.assists += Number(assists ?? 0);
				teamAccumulator.gold += Number(team.team_gold_earned_display ?? 0);
				teamAccumulator.totalDamageToChamps += teamDamageTotal;
				teamAccumulator.totalDamageToObjectives += teamObjectiveDamage;
				teamAccumulator.totalVisionScore += teamVisionScore;
				teamAccumulator.totalWardsPlaced += teamWardsPlaced;
				const towersThisGame = objectiveCounts
					? objectiveValueAt(objectiveCounts, 0)
					: teamPlayers.reduce((total, player) => total + (player.misc?.towers_destroyed ?? 0), 0);
				teamAccumulator.towers += towersThisGame;
				if (objectiveCounts) {
					const baronsThisGame = objectiveValueAt(objectiveCounts, 2);
					const dragonsThisGame = objectiveValueAt(objectiveCounts, 3);
					teamAccumulator.barons += baronsThisGame;
					teamAccumulator.dragons += dragonsThisGame;
					teamAccumulator.objectiveControl += baronsThisGame + dragonsThisGame;
					teamAccumulator.objectiveGames += 1;
				}
				if (hasRecordedFirstBlood) {
					teamAccumulator.firstBloodGames += 1;
					if (index === firstBloodTeamIndex) {
						teamAccumulator.firstBloods += 1;
					}
				}
			}

			if (needsTeamSummaries || needsPlayerAccumulators || needsChampionAccumulators) {
				for (const player of teamPlayers) {
					const rawName = player.summoner ?? 'Unknown Summoner';
					const resolvedIdentity = playerIdentityResolver?.resolve(rawName);
					const name = resolvedIdentity?.displayName ?? rawName;
					const champion = player.champion ?? 'Unknown Champion';
					const {
						kills: playerKills,
						deaths: playerDeaths,
						assists: playerAssists
					} = parseKda(player.combat?.kda);
					const damageToChamps = player.damage_dealt?.total_to_champions ?? 0;
					const cs =
						(player.income_and_minions?.minions_killed ?? 0) +
						(player.income_and_minions?.neutral_minions_killed ?? 0);
					const visionScore = player.vision?.vision_score ?? 0;
					const wardsPlaced = player.vision?.wards_placed ?? 0;
					const goldEarned = player.income_and_minions?.gold_earned ?? 0;
					const damageShare =
						teamDamageTotal > 0 && Number.isFinite(damageToChamps)
							? Math.max(0, damageToChamps) / teamDamageTotal
							: 0;

					if (needsTeamSummaries && teamAccumulator) {
						const teamContribution =
							teamAccumulator.playerContributions.get(name) ??
							teamAccumulator.playerContributions
								.set(name, {
									name,
									games: 0,
									damage: 0,
									objectiveDamage: 0,
									visionScore: 0,
									wardsPlaced: 0,
									damageShareSum: 0,
									kills: 0,
									deaths: 0,
									assists: 0,
									championCounts: new Map()
								})
								.get(name)!;

						teamContribution.games += 1;
						teamContribution.damage += damageToChamps;
						teamContribution.objectiveDamage +=
							player.damage_dealt?.total_damage_to_objectives ?? 0;
						teamContribution.visionScore += visionScore;
						teamContribution.wardsPlaced += wardsPlaced;
						teamContribution.damageShareSum += damageShare;
						teamContribution.kills += playerKills;
						teamContribution.deaths += playerDeaths;
						teamContribution.assists += playerAssists;
						teamContribution.championCounts.set(
							champion,
							(teamContribution.championCounts.get(champion) ?? 0) + 1
						);
					}

					if (needsPlayerAccumulators) {
						const accumulator =
							playerAccumulators.get(name) ??
							playerAccumulators.set(name, createPlayerAccumulator(name)).get(name)!;

						accumulator.teams.add(teamTagFromRaw(team));
						accumulator.games += 1;
						accumulator.kills += playerKills;
						accumulator.deaths += playerDeaths;
						accumulator.assists += playerAssists;
						accumulator.totalDamageToChamps += damageToChamps;
						accumulator.totalCs += cs;
						accumulator.totalVisionScore += visionScore;
						accumulator.totalWardsPlaced += wardsPlaced;
						accumulator.totalDurationSeconds += game.durationSeconds;
						accumulator.damageShareSum += damageShare;
						accumulator.damageShareSamples += damageShare > 0 ? 1 : 0;
						accumulator.goldEarned += goldEarned;
						accumulator.championCounts.set(
							champion,
							(accumulator.championCounts.get(champion) ?? 0) + 1
						);

						if (winningTeams.has(index)) {
							accumulator.wins += 1;
						}
					}

					if (needsChampionAccumulators) {
						const championAccumulator =
							championAccumulators.get(champion) ??
							championAccumulators
								.set(champion, createChampionAccumulator(champion))
								.get(champion)!;

						championAccumulator.picks += 1;
						championAccumulator.totalDamageToChamps += damageToChamps;
						championAccumulator.kills += playerKills;
						championAccumulator.deaths += playerDeaths;
						championAccumulator.assists += playerAssists;
						championAccumulator.totalDurationSeconds += game.durationSeconds;
						championAccumulator.totalCs += cs;
						championAccumulator.totalGold += goldEarned;

						if (winningTeams.has(index)) {
							championAccumulator.wins += 1;
						}

						totalPickOccurrences += 1;
					}
				}
			}

			if (needsChampionAccumulators) {
				(team.bans ?? []).forEach((ban) => {
					const champion = ban?.trim();
					if (!champion) return;

					const championAccumulator =
						championAccumulators.get(champion) ??
						championAccumulators.set(champion, createChampionAccumulator(champion)).get(champion)!;

					championAccumulator.bans += 1;
				});
			}
		});

		if (needsMatchTimeline) {
			const sortedTeams = [...game.teams].sort(
				(a, b) => (b.team_gold_earned_display ?? 0) - (a.team_gold_earned_display ?? 0)
			);
			const winner = sortedTeams[0];
			const loser = sortedTeams[1];

			matchTimeline.push({
				code: `#${game.id.toUpperCase()}`,
				games:
					winner && loser
						? `${winner.name ?? 'Team A'} ${winner.kills_deaths_assists?.[0] ?? 0} - ${
								loser.kills_deaths_assists?.[0] ?? 0
							} ${loser.name ?? 'Team B'}`
						: `${winner?.name ?? 'Team'} victory`,
				result: winner?.name ?? 'Victory',
				keyMoment: null,
				date: game.meta.date ?? '--',
				duration: game.meta.game_time ?? formatDuration(game.durationSeconds)
			});
		}
	}

	const overviewMetrics = needsOverview
		? buildOverview(totalGames, totalDurationSeconds, teamKdaValues, killDifferentials)
		: [];
	const playerHighlights = needsPlayerHighlights
		? buildPlayerHighlights(playerAccumulators, scope)
		: [];
	const playerDetails = needsPlayerDetails ? buildPlayerDetails(playerAccumulators) : [];
	const championStats = needsChampionAccumulators
		? buildChampionStats(championAccumulators, totalPickOccurrences, totalGames)
		: { championAnalytics: [], championDetails: [] };
	const teamSummaries = needsTeamSummaries ? buildTeamSummaries(teamAccumulators) : [];
	const pickupSeasons = needsPickupSeasons
		? Array.from(pickupSeasonCounts.entries())
				.map(([id, games]) => ({ id, label: id, games }))
				.sort((a, b) => b.id.localeCompare(a.id))
		: [];

	const lastUpdated = games[0]?.meta.date ?? null;

	return {
		overviewMetrics,
		teamSummaries,
		playerHighlights,
		championAnalytics: needsChampionAnalytics ? championStats.championAnalytics : [],
		championDetails: needsChampionDetails ? championStats.championDetails : [],
		playerDetails,
		matchTimeline,
		totalGames,
		lastUpdated,
		pickupSeasons,
		sourceSummary
	};
}

function deriveSeasonFromDate(dateValue?: string | null): string | null {
	if (!dateValue) return null;
	const parsed = new Date(dateValue);
	if (Number.isFinite(parsed.valueOf())) {
		return `S${parsed.getUTCFullYear()}`;
	}

	const match = dateValue.match(/(20\\d{2}|19\\d{2})/);
	if (match) {
		return `S${match[1]}`;
	}

	return null;
}
