import { existsSync } from 'fs';
import { readdir, readFile } from 'fs/promises';
import path from 'path';
import { hasMongoConfiguration } from './mongo/client';
import { listGames, type GameScope, type GameScopeFilter } from './mongo/games-repository';

type MaybeNumber = number | undefined | null;

interface RawGame {
	meta?: {
		result?: string | null;
		map?: string | null;
		queue?: string | null;
		game_time?: string | null;
		date?: string | null;
		game_id?: string | null;
	};
	teams?: RawTeam[];
}

interface RawTeam {
	name?: string | null;
	displayName?: string | null;
	shortName?: string | null;
	kills_deaths_assists?: [MaybeNumber, MaybeNumber, MaybeNumber];
	team_gold_earned_display?: MaybeNumber;
	objectives_from_scoreboard_order?: MaybeNumber[];
	bans?: (string | null | undefined)[];
	players?: RawPlayer[];
}

interface RawPlayer {
	team?: string | null;
	summoner?: string | null;
	champion?: string | null;
	combat?: {
		kda?: string | null;
	};
	damage_dealt?: {
		total_to_champions?: MaybeNumber;
		total_damage_to_objectives?: MaybeNumber;
		total_damage_to_turrets?: MaybeNumber;
	};
	damage_taken_and_healed?: {
		damage_taken?: MaybeNumber;
		damage_healed?: MaybeNumber;
	};
	vision?: {
		vision_score?: MaybeNumber;
		wards_placed?: MaybeNumber;
		wards_destroyed?: MaybeNumber;
		control_wards_purchased?: MaybeNumber;
	};
	income_and_minions?: {
		gold_earned?: MaybeNumber;
		minions_killed?: MaybeNumber;
		neutral_minions_killed?: MaybeNumber;
	};
	misc?: {
		towers_destroyed?: MaybeNumber;
		inhibitors_destroyed?: MaybeNumber;
	};
}

function teamTagFromRaw(team: RawTeam): string {
	const label =
		typeof team?.displayName === 'string' && team.displayName.trim().length
			? team.displayName.trim()
			: typeof team?.shortName === 'string' && team.shortName.trim().length
				? team.shortName.trim()
				: typeof team?.name === 'string' && team.name.trim().length
					? team.name.trim()
					: 'Unknown';

	const normalized = label.toLowerCase();
	if (normalized === 'blue side') return 'BS';
	if (normalized === 'red side') return 'RS';

	if (label.length <= 18) return label;

	const initials = label
		.split(/\s+/)
		.map((word) => word.charAt(0).toUpperCase())
		.join('');
	return initials.length >= 2 ? initials : label.slice(0, 4);
}

interface OverviewMetric {
	label: string;
	value: string;
	change?: string | null;
	accent: string;
	description?: string;
}

interface PlayerHighlight {
	name: string;
	team: string;
	games: number;
	kda: string;
	winRate: string;
	damageShare: string;
	csPerMin: string;
	wardsPlaced: string;
	signature: string;
	damagePerGame: string;
}

export interface ChampionAnalyticsEntry {
	champion: string;
	pickRate: string;
	banRate: string;
	winRate: string;
	presence: string;
	games: number;
	primaryRole: string;
	hot: boolean;
}

export interface ChampionDetail {
	champion: string;
	picks: number;
	bans: number;
	presence: string;
	presenceValue: number;
	wins: number;
	losses: number;
	winRate: string;
	kda: string;
	averageGameTime: string;
	csPerMin: string;
	damagePerMin: string;
	goldPerMin: string;
}

export interface PlayerDetail {
	name: string;
	teams: string;
	games: number;
	wins: number;
	losses: number;
	winRate: string;
	kda: string;
	averageGameTime: string;
	csPerMin: string;
	damagePerMin: string;
	goldPerMin: string;
	damageShare: string;
	visionScorePerGame: string;
	wardsPerGame: string;
	signatureChampion: string;
}

export type StatsScopeFilter = GameScopeFilter;

function matchesScope(game: LoadedGame, filter?: StatsScopeFilter): boolean {
	if (!filter) return true;

	const normalizedScope = filter.scope;

	if (normalizedScope === 'pickup') {
		const isPickup = game.scope === 'pickup' || (!game.tournamentId && !game.tournamentStageId);
		return isPickup;
	}

	if (normalizedScope === 'tournament') {
		if (game.scope !== 'tournament' && !game.tournamentId) {
			return false;
		}
	}

	if (filter.tournamentId && game.tournamentId !== filter.tournamentId) {
		return false;
	}

	if (filter.tournamentStageId && game.tournamentStageId !== filter.tournamentStageId) {
		return false;
	}

	if (normalizedScope && normalizedScope !== 'tournament') {
		return game.scope === normalizedScope;
	}

	return true;
}

interface TeamSummary {
	name: string;
	displayName?: string;
	shortName?: string;
	record: string;
	winRate: string;
	kda: string;
	avgGold: string;
	damagePerGame: string;
	towersPerGame: string;
	topPerformers: { name: string; note: string }[];
}

interface MatchTimelineEntry {
	code: string;
	games: string;
	result: string;
	keyMoment: string | null;
	date: string;
	duration: string;
}

export interface StatsPageData {
	overviewMetrics: OverviewMetric[];
	teamSummaries: TeamSummary[];
	playerHighlights: PlayerHighlight[];
	championAnalytics: ChampionAnalyticsEntry[];
	championDetails: ChampionDetail[];
	playerDetails: PlayerDetail[];
	matchTimeline: MatchTimelineEntry[];
	totalGames: number;
	lastUpdated: string | null;
	sourceSummary?: {
		collectionId: string;
		pickupGames: number;
		tournamentGames: number;
		total: number;
		tournamentsByStage: Array<{
			tournamentId: string | null;
			stageId: string | null;
			games: number;
		}>;
	};
}

const STATS_CACHE_TTL_MS = 30_000;

type CacheKey = string;

interface StatsCacheEntry {
	data: StatsPageData;
	expiresAt: number;
	collectionId: string;
	scopeKey: string;
}

const statsCache = new Map<CacheKey, StatsCacheEntry>();
const statsCachePromises = new Map<CacheKey, Promise<StatsPageData>>();

function normalizeCollectionId(collectionId?: string): string {
	return collectionId?.trim().toLowerCase() || 'default';
}

function createScopeCacheKey(scope?: StatsScopeFilter): string {
	if (!scope) return 'all';
	const parts = [`scope:${scope.scope ?? 'all'}`];
	if (scope.tournamentId) {
		parts.push(`tournament:${scope.tournamentId}`);
	}
	if (scope.tournamentStageId) {
		parts.push(`stage:${scope.tournamentStageId}`);
	}
	return parts.join('|');
}

function createStatsCacheKey(collectionId?: string, scope?: StatsScopeFilter): CacheKey {
	return `${normalizeCollectionId(collectionId)}::${createScopeCacheKey(scope)}`;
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

export function invalidateStatsCache(
	options: { collectionId?: string; scope?: StatsScopeFilter } = {}
): void {
	if (!statsCache.size && !statsCachePromises.size) return;

	const normalizedCollection = options.collectionId
		? normalizeCollectionId(options.collectionId)
		: undefined;
	const scopeKey = options.scope ? createScopeCacheKey(options.scope) : undefined;

	if (!normalizedCollection && !scopeKey) {
		statsCache.clear();
		statsCachePromises.clear();
		return;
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
		const [keyCollection, keyScope] = key.split('::');
		const matchesCollection = normalizedCollection ? keyCollection === normalizedCollection : true;
		const matchesScope = scopeKey ? keyScope === scopeKey : true;
		return matchesCollection && matchesScope;
	});
}

interface LoadedGame {
	id: string;
	path: string;
	collectionId: string;
	scope: GameScope;
	tournamentId: string | null;
	tournamentStageId: string | null;
	meta: Required<NonNullable<RawGame['meta']>>;
	teams: Required<RawTeam>[];
	players: RawPlayer[];
	durationSeconds: number;
}

interface PlayerAccumulator {
	name: string;
	teams: Set<string>;
	games: number;
	wins: number;
	kills: number;
	deaths: number;
	assists: number;
	totalDamageToChamps: number;
	totalCs: number;
	totalVisionScore: number;
	totalWardsPlaced: number;
	totalDurationSeconds: number;
	damageShareSum: number;
	damageShareSamples: number;
	goldEarned: number;
	championCounts: Map<string, number>;
}

interface ChampionAccumulator {
	champion: string;
	picks: number;
	wins: number;
	bans: number;
	totalDamageToChamps: number;
	kills: number;
	deaths: number;
	assists: number;
	totalDurationSeconds: number;
	totalCs: number;
	totalGold: number;
}

interface TeamPlayerContribution {
	name: string;
	games: number;
	damage: number;
	damageShareSum: number;
	kills: number;
	deaths: number;
	assists: number;
}

interface TeamAccumulator {
	name: string;
	displayName?: string;
	shortName?: string;
	games: number;
	wins: number;
	kills: number;
	deaths: number;
	assists: number;
	gold: number;
	towers: number;
	totalDamageToChamps: number;
	playerContributions: Map<string, TeamPlayerContribution>;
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

function parseDuration(value: string | null | undefined): number {
	if (!value) return 0;
	const parts = value.split(':').map((segment) => Number.parseInt(segment.trim(), 10));

	if (parts.length === 2) {
		const [minutes, seconds] = parts;
		if (Number.isFinite(minutes) && Number.isFinite(seconds)) {
			return minutes * 60 + seconds;
		}
	}

	return 0;
}

function formatDuration(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds <= 0) return '--';

	const totalSeconds = Math.round(seconds);
	const minutes = Math.floor(totalSeconds / 60);
	const remainder = totalSeconds % 60;
	return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

function parseKda(value: string | null | undefined) {
	const fallback = { kills: 0, deaths: 0, assists: 0 };
	if (!value) return fallback;

	const [kills, deaths, assists] = value
		.split('/')
		.map((segment) => Number.parseInt(segment.trim(), 10));

	return {
		kills: Number.isFinite(kills) ? kills : 0,
		deaths: Number.isFinite(deaths) ? deaths : 0,
		assists: Number.isFinite(assists) ? assists : 0
	};
}

function formatPercent(value: number): string {
	if (!Number.isFinite(value) || value <= 0) return '0%';
	return `${(value * 100).toFixed(1)}%`;
}

function formatNumber(
	value: number,
	options: { decimals?: number; compact?: boolean } = {}
): string {
	const { decimals = 0, compact = false } = options;

	if (!Number.isFinite(value)) return '0';

	const formatter = new Intl.NumberFormat('en-US', {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
		notation: compact ? 'compact' : 'standard'
	});

	return formatter.format(value);
}

function isObject<T>(value: T | null | undefined): value is T {
	return typeof value === 'object' && value !== null;
}

async function collectJsonFiles(dir: string): Promise<string[]> {
	const discovered: string[] = [];
	const queue: string[] = [dir];

	while (queue.length) {
		const current = queue.pop();
		if (!current) continue;

		const entries = await readdir(current, { withFileTypes: true }).catch(() => []);

		for (const entry of entries) {
			const fullPath = path.join(current, entry.name);

			if (entry.isDirectory()) {
				queue.push(fullPath);
				continue;
			}

			if (entry.isFile() && entry.name.endsWith('.json')) {
				discovered.push(fullPath);
			}
		}
	}

	return discovered;
}

function inferContextFromPath(
	filePath: string,
	collectionIdHint?: string
): { collectionId: string; scope: GameScope } {
	const normalizedHint = collectionIdHint?.trim();
	if (normalizedHint) {
		const scope: GameScope = filePath.includes('tournament') ? 'tournament' : 'pickup';
		return { collectionId: normalizedHint, scope };
	}

	const parts = filePath.split(/[\\/]/);
	const collectionsIndex = parts.findIndex((part) => part === 'collections');

	if (collectionsIndex !== -1 && parts.length > collectionsIndex + 1) {
		const id = parts[collectionsIndex + 1] ?? 'default';
		const scope: GameScope = parts.includes('tournaments') ? 'tournament' : 'pickup';
		return { collectionId: id, scope };
	}

	const scope: GameScope = parts.includes('tournaments') ? 'tournament' : 'pickup';
	return { collectionId: 'default', scope };
}

const globbedGames = import.meta.glob('../../static/{games,collections}/**/*.json', {
	eager: true
}) as Record<string, { default: RawGame }>;

async function loadGames(
	collectionId?: string,
	scopeFilter?: GameScopeFilter
): Promise<LoadedGame[]> {
	if (hasMongoConfiguration()) {
		const mongoGames = await loadGamesFromMongo(collectionId, scopeFilter);
		if (mongoGames.length) {
			return scopeFilter
				? mongoGames.filter((game) => matchesScope(game, scopeFilter))
				: mongoGames;
		}
	}

	return loadGamesFromDisk(collectionId, scopeFilter);
}

async function loadGamesFromMongo(
	collectionId?: string,
	scopeFilter?: GameScopeFilter
): Promise<LoadedGame[]> {
	try {
		const documents = await listGames(collectionId, scopeFilter);
		const games: LoadedGame[] = [];

		for (const document of documents) {
			const slug =
				typeof document.slug === 'string' && document.slug.length
					? document.slug
					: document._id.toString();
			const virtualPath = path.join('mongo', `${slug}.json`);
			const scope: GameScope =
				document.scope === 'tournament'
					? 'tournament'
					: document.scope === 'pickup'
						? 'pickup'
						: document.tournamentId
							? 'tournament'
							: 'pickup';
			const gameCollectionId =
				collectionId ??
				(Array.isArray(document.collectionIds) && document.collectionIds.length
					? (document.collectionIds[0] ?? null)
					: null) ??
				document.leagueId ??
				'default';
			const tournamentId =
				typeof document.tournamentId === 'string' && document.tournamentId.trim().length
					? document.tournamentId.trim()
					: null;
			const tournamentStageId =
				typeof document.tournamentStageId === 'string' && document.tournamentStageId.trim().length
					? document.tournamentStageId.trim()
					: null;
			const loaded = normalizeGame(document as RawGame, virtualPath, {
				collectionId: gameCollectionId,
				scope,
				tournamentId,
				tournamentStageId
			});

			if (loaded) {
				games.push(loaded);
			}
		}

		const filtered = scopeFilter ? games.filter((game) => matchesScope(game, scopeFilter)) : games;
		return sortGames(filtered);
	} catch (error) {
		console.warn('[stats-aggregator] Failed to load games from MongoDB:', error);
		return [];
	}
}

async function loadGamesFromDisk(
	collectionId?: string,
	scopeFilter?: GameScopeFilter
): Promise<LoadedGame[]> {
	type DiskTarget = { dir: string; collectionId: string; scope: GameScope };
	const normalizedCollection = collectionId?.trim();
	const games: LoadedGame[] = [];
	const seen = new Set<string>();

	const resolvePath = (...segments: string[]) => path.resolve(process.cwd(), ...segments);

	const targets: DiskTarget[] = [];

	if (normalizedCollection) {
		targets.push(
			{
				dir: resolvePath('static', 'collections', normalizedCollection, 'games'),
				collectionId: normalizedCollection,
				scope: 'pickup'
			},
			{
				dir: resolvePath('static', 'collections', normalizedCollection, 'tournaments'),
				collectionId: normalizedCollection,
				scope: 'tournament'
			},
			{
				dir: resolvePath('collections', normalizedCollection, 'games'),
				collectionId: normalizedCollection,
				scope: 'pickup'
			},
			{
				dir: resolvePath('collections', normalizedCollection, 'tournaments'),
				collectionId: normalizedCollection,
				scope: 'tournament'
			},
			{
				dir: resolvePath('static', 'games', normalizedCollection),
				collectionId: normalizedCollection,
				scope: 'pickup'
			},
			{
				dir: resolvePath('games', normalizedCollection),
				collectionId: normalizedCollection,
				scope: 'pickup'
			},
			{
				dir: resolvePath('..', 'games', normalizedCollection),
				collectionId: normalizedCollection,
				scope: 'pickup'
			}
		);
	}

	const genericTargets: DiskTarget[] = [
		{
			dir: resolvePath('static', 'games'),
			collectionId: normalizedCollection ?? 'default',
			scope: 'pickup'
		},
		{ dir: resolvePath('games'), collectionId: normalizedCollection ?? 'default', scope: 'pickup' },
		{
			dir: resolvePath('..', 'games'),
			collectionId: normalizedCollection ?? 'default',
			scope: 'pickup'
		}
	];

	const ingestTargets = async (candidates: DiskTarget[]) => {
		for (const candidate of candidates) {
			if (!existsSync(candidate.dir)) continue;

			const files = await collectJsonFiles(candidate.dir);

			for (const filePath of files) {
				if (seen.has(filePath)) continue;
				seen.add(filePath);

				try {
					const rawContent = await readFile(filePath, 'utf-8');
					const parsed = JSON.parse(rawContent) as RawGame;
					const loaded = normalizeGame(parsed, filePath, {
						collectionId: candidate.collectionId,
						scope: candidate.scope
					});

					if (loaded) games.push(loaded);
				} catch (error) {
					console.warn(`[stats-aggregator] Failed to parse ${filePath}:`, error);
				}
			}
		}
	};

	await ingestTargets(targets);

	if (!games.length) {
		await ingestTargets(genericTargets);
	}

	if (!games.length && Object.keys(globbedGames).length) {
		for (const [virtualPath, module] of Object.entries(globbedGames)) {
			const { collectionId: inferredCollection, scope } = inferContextFromPath(
				virtualPath,
				normalizedCollection
			);
			const loaded = normalizeGame(module.default, virtualPath, {
				collectionId: inferredCollection,
				scope
			});
			if (loaded) games.push(loaded);
		}
	}

	if (!games.length) {
		const inspectedDirs = [...targets, ...genericTargets].map((target) => target.dir);
		console.warn('[stats-aggregator] No games found. Checked directories:', inspectedDirs);
	}

	const filteredGames = scopeFilter
		? games.filter((game) => matchesScope(game, scopeFilter))
		: games;
	return sortGames(filteredGames);
}

function average(array: number[]): number {
	if (!array.length) return 0;
	const total = array.reduce((sum, value) => sum + value, 0);
	return total / array.length;
}

function determineWinningTeamIndices(game: LoadedGame): Set<number> {
	const goldValues = game.teams.map((team) => team.team_gold_earned_display ?? 0);
	const maxGold = Math.max(...goldValues);

	return new Set(
		goldValues
			.map((value, index) => ({ value, index }))
			.filter((entry) => entry.value === maxGold)
			.map((entry) => entry.index)
	);
}

export async function loadStats(
	collectionId?: string,
	scope?: StatsScopeFilter
): Promise<StatsPageData> {
	const useCache = isCacheActive();
	const cacheKey = createStatsCacheKey(collectionId, scope);

	if (useCache) {
		const cached = statsCache.get(cacheKey);
		if (cached && cached.expiresAt > Date.now()) {
			return cached.data;
		}

		const pending = statsCachePromises.get(cacheKey);
		if (pending) {
			return pending;
		}
	}

	const computePromise = buildStats(collectionId, scope);

	if (useCache) {
		statsCachePromises.set(cacheKey, computePromise);
	}

	try {
		const result = await computePromise;

		if (useCache) {
			statsCache.set(cacheKey, {
				data: result,
				expiresAt: Date.now() + STATS_CACHE_TTL_MS,
				collectionId: normalizeCollectionId(collectionId),
				scopeKey: createScopeCacheKey(scope)
			});
		}

		return result;
	} finally {
		if (useCache) {
			statsCachePromises.delete(cacheKey);
		}
	}
}

async function buildStats(collectionId?: string, scope?: StatsScopeFilter): Promise<StatsPageData> {
	const games = await loadGames(collectionId, scope);
	const fallbackCollectionId = collectionId ?? 'default';
	const useTournamentLabels = scope?.scope === 'tournament';

	if (!games.length) {
		return {
			overviewMetrics: DEFAULT_OVERVIEW,
			teamSummaries: [],
			playerHighlights: [],
			championAnalytics: [],
			championDetails: [],
			playerDetails: [],
			matchTimeline: [],
			totalGames: 0,
			lastUpdated: null,
			sourceSummary: {
				collectionId: fallbackCollectionId,
				pickupGames: 0,
				tournamentGames: 0,
				total: 0,
				tournamentsByStage: []
			}
		};
	}

	const totalGames = games.length;
	const resolvedCollectionId = collectionId ?? games[0]?.collectionId ?? 'default';
	const sourceSummary = {
		collectionId: resolvedCollectionId,
		pickupGames: 0,
		tournamentGames: 0,
		total: totalGames,
		tournamentsByStage: [] as Array<{
			tournamentId: string | null;
			stageId: string | null;
			games: number;
		}>
	};

	const stageCounts = new Map<
		string,
		{
			tournamentId: string | null;
			stageId: string | null;
			games: number;
		}
	>();

	for (const game of games) {
		if (game.scope === 'tournament') {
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
		} else {
			sourceSummary.pickupGames += 1;
		}
	}

	sourceSummary.tournamentsByStage = Array.from(stageCounts.values()).sort((a, b) => {
		const tournamentCompare = (a.tournamentId ?? '').localeCompare(b.tournamentId ?? '');
		if (tournamentCompare !== 0) return tournamentCompare;
		return (a.stageId ?? '').localeCompare(b.stageId ?? '');
	});

	let totalDurationSeconds = 0;
	const teamKdaValues: number[] = [];
	const teamGoldValues: number[] = [];
	const killDifferentials: number[] = [];

	const playerAccumulators = new Map<string, PlayerAccumulator>();
	const championAccumulators = new Map<string, ChampionAccumulator>();
	const teamAccumulators = new Map<string, TeamAccumulator>();

	let totalPickOccurrences = 0;

	const matchTimeline: MatchTimelineEntry[] = [];

	for (const game of games) {
		const isTournamentContext = game.scope === 'tournament';
		const allowCustomLabels = useTournamentLabels && isTournamentContext;
		const winningTeams = determineWinningTeamIndices(game);
		const teamKills = game.teams.map((team) => team.kills_deaths_assists?.[0] ?? 0);

		totalDurationSeconds += game.durationSeconds;

		if (teamKills.length >= 2) {
			const [first, second] = teamKills;
			killDifferentials.push(Math.abs(first - second));
		}

		game.teams.forEach((team, index) => {
			const [kills, deaths, assists] = team.kills_deaths_assists ?? [0, 0, 0];
			const kda = (Number(kills) + Number(assists ?? 0)) / Math.max(1, Number(deaths ?? 0));

			if (Number.isFinite(kda)) {
				teamKdaValues.push(kda);
			}

			if (Number.isFinite(team.team_gold_earned_display ?? null)) {
				teamGoldValues.push(Number(team.team_gold_earned_display));
			}

			const teamPlayers = Array.isArray(team.players) ? team.players : [];
			const teamDamageTotal = teamPlayers.reduce(
				(sum, player) => sum + (player.damage_dealt?.total_to_champions ?? 0),
				0
			);
			const baseName = team.name ?? `Team ${index + 1}`;
			const displayName =
				allowCustomLabels &&
				typeof team.displayName === 'string' &&
				team.displayName.trim().length
					? team.displayName.trim()
					: undefined;
			const shortName =
				allowCustomLabels &&
				typeof team.shortName === 'string' &&
				team.shortName.trim().length
					? team.shortName.trim()
					: undefined;
			// Only group by display/short name when the current view is tournament-only
			const teamName = allowCustomLabels ? displayName ?? shortName ?? baseName : baseName;

			const teamAccumulator =
				teamAccumulators.get(teamName) ??
				teamAccumulators
					.set(teamName, {
						name: teamName,
						displayName,
						shortName,
						games: 0,
						wins: 0,
						kills: 0,
						deaths: 0,
						assists: 0,
						gold: 0,
						towers: 0,
						totalDamageToChamps: 0,
						playerContributions: new Map()
					})
					.get(teamName)!;

			// Preserve the first non-empty display/short name we encounter for this team bucket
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
			const towersThisGame = teamPlayers.reduce(
				(total, player) => total + (player.misc?.towers_destroyed ?? 0),
				0
			);
			teamAccumulator.towers += towersThisGame;

			for (const player of teamPlayers) {
				const name = player.summoner ?? 'Unknown Summoner';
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

				const teamContribution =
					teamAccumulator.playerContributions.get(name) ??
					teamAccumulator.playerContributions
						.set(name, {
							name,
							games: 0,
							damage: 0,
							damageShareSum: 0,
							kills: 0,
							deaths: 0,
							assists: 0
						})
						.get(name)!;

				teamContribution.games += 1;
				teamContribution.damage += damageToChamps;
				teamContribution.damageShareSum += damageShare;
				teamContribution.kills += playerKills;
				teamContribution.deaths += playerDeaths;
				teamContribution.assists += playerAssists;

				const accumulator =
					playerAccumulators.get(name) ??
					playerAccumulators
						.set(name, {
							name,
							teams: new Set(),
							games: 0,
							wins: 0,
							kills: 0,
							deaths: 0,
							assists: 0,
							totalDamageToChamps: 0,
							totalCs: 0,
							totalVisionScore: 0,
							totalWardsPlaced: 0,
							totalDurationSeconds: 0,
							damageShareSum: 0,
							damageShareSamples: 0,
							goldEarned: 0,
							championCounts: new Map()
						})
						.get(name)!;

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

				const championAccumulator =
					championAccumulators.get(champion) ??
					championAccumulators
						.set(champion, {
							champion,
							picks: 0,
							wins: 0,
							bans: 0,
							totalDamageToChamps: 0,
							kills: 0,
							deaths: 0,
							assists: 0,
							totalDurationSeconds: 0,
							totalCs: 0,
							totalGold: 0
						})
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

			(team.bans ?? []).forEach((ban) => {
				const champion = ban?.trim();
				if (!champion) return;

				const championAccumulator =
					championAccumulators.get(champion) ??
					championAccumulators
						.set(champion, {
							champion,
							picks: 0,
							wins: 0,
							bans: 0,
							totalDamageToChamps: 0,
							kills: 0,
							deaths: 0,
							assists: 0,
							totalDurationSeconds: 0,
							totalCs: 0,
							totalGold: 0
						})
						.get(champion)!;

				championAccumulator.bans += 1;
			});
		});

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

	const overviewMetrics: OverviewMetric[] = [
		{
			label: 'Games Played',
			value: `${totalGames}`,
			change: null,
			accent: ACCENT_CLASSES[0]
		}
	];

	if (totalGames > 0) {
		overviewMetrics.push(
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

	const MIN_HIGHLIGHT_GAMES = 10;

	const playerHighlights: PlayerHighlight[] = Array.from(playerAccumulators.values())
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
		.filter((player) => player.games > MIN_HIGHLIGHT_GAMES)
		.sort(
			(a, b) =>
				(b.performanceScore ?? 0) - (a.performanceScore ?? 0) ||
				(b.kdaNumeric ?? 0) - (a.kdaNumeric ?? 0)
		)
		.slice(0, 6)
		.map(({ kdaNumeric, performanceScore, ...rest }) => rest);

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

	const playerDetails: PlayerDetail[] = playerStats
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

	const teamSummaries: TeamSummary[] = Array.from(teamAccumulators.values())
		.map((team) => {
			const losses = Math.max(0, team.games - team.wins);
			const kdaValue = (team.kills + team.assists) / Math.max(1, team.deaths);
			const avgGold = team.gold / Math.max(1, team.games);
			const avgDamage = team.totalDamageToChamps / Math.max(1, team.games);
			const towersPerGame = team.towers / Math.max(1, team.games);

			const topPerformers = Array.from(team.playerContributions.values())
				.map((contribution) => {
					const avgShare =
						contribution.games > 0 ? contribution.damageShareSum / contribution.games : 0;
					const kda =
						contribution.deaths === 0
							? contribution.kills + contribution.assists
							: (contribution.kills + contribution.assists) / Math.max(1, contribution.deaths);
					const kdaLabel = contribution.deaths === 0 ? 'Perfect' : kda.toFixed(1);

					return {
						name: contribution.name,
						avgShare,
						kda,
						note: `Damage share ${formatPercent(avgShare)} | ${
							kdaLabel === 'Perfect' ? 'Perfect KDA' : `KDA ${kdaLabel}`
						}`
					};
				})
				.sort((a, b) => b.avgShare - a.avgShare || b.kda - a.kda)
				.slice(0, 5)
				.map(({ name, note }) => ({ name, note }));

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
				topPerformers
			};
		})
		.sort((a, b) => Number.parseFloat(b.winRate) - Number.parseFloat(a.winRate));

	const lastUpdated = games[0]?.meta.date ?? null;

	return {
		overviewMetrics,
		teamSummaries,
		playerHighlights,
		championAnalytics,
		championDetails,
		playerDetails,
		matchTimeline,
		totalGames,
		lastUpdated,
		sourceSummary
	};
}

function normalizeGame(
	raw: RawGame,
	filePath: string,
	context: {
		collectionId: string;
		scope: GameScope;
		tournamentId?: string | null;
		tournamentStageId?: string | null;
	}
): LoadedGame | null {
	if (!isObject(raw.meta) || !Array.isArray(raw.teams)) return null;

	const teams = raw.teams.filter(isObject) as Required<RawTeam>[];
	if (teams.length === 0) return null;

	const durationSeconds = parseDuration(raw.meta?.game_time ?? null);
	const sanitizedPath = filePath.split('?')[0];
	const parsedPath = path.parse(sanitizedPath);

	return {
		id: parsedPath.name,
		path: sanitizedPath,
		collectionId: context.collectionId,
		scope: context.scope,
		tournamentId: context.tournamentId ?? null,
		tournamentStageId: context.tournamentStageId ?? null,
		meta: {
			result: raw.meta?.result ?? null,
			map: raw.meta?.map ?? null,
			queue: raw.meta?.queue ?? null,
			game_time: raw.meta?.game_time ?? null,
			date: raw.meta?.date ?? null,
			game_id: raw.meta?.game_id ?? null
		},
		teams,
		players: teams.flatMap((team) => (Array.isArray(team.players) ? team.players : [])),
		durationSeconds
	};
}

function sortGames(games: LoadedGame[]): LoadedGame[] {
	return games.sort((a, b) => {
		const dateA = Date.parse(a.meta.date ?? '');
		const dateB = Date.parse(b.meta.date ?? '');

		if (Number.isFinite(dateA) && Number.isFinite(dateB)) {
			return dateB - dateA;
		}

		return b.id.localeCompare(a.id);
	});
}
