import { readdir, readFile } from 'fs/promises';
import path from 'path';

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

interface ChampionAnalyticsEntry {
	champion: string;
	pickRate: string;
	banRate: string;
	winRate: string;
	games: number;
	primaryRole: string;
	hot: boolean;
}

interface TeamSummary {
	name: string;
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
	matchTimeline: MatchTimelineEntry[];
	totalGames: number;
	lastUpdated: string | null;
}

interface LoadedGame {
	id: string;
	path: string;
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

	const [kills, deaths, assists] = value.split('/').map((segment) => Number.parseInt(segment.trim(), 10));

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

function formatNumber(value: number, options: { decimals?: number; compact?: boolean } = {}): string {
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

async function loadGamesFromDisk(): Promise<LoadedGame[]> {
	const baseDir = path.resolve(process.cwd(), '..', 'games');
	const entries = await readdir(baseDir, { withFileTypes: true }).catch(() => []);

	const games: LoadedGame[] = [];

	for (const entry of entries) {
		if (!entry.isFile() || !entry.name.endsWith('.json')) continue;

		const filePath = path.join(baseDir, entry.name);

		try {
			const rawContent = await readFile(filePath, 'utf-8');
			const parsed = JSON.parse(rawContent) as RawGame;

			if (!isObject(parsed.meta) || !Array.isArray(parsed.teams)) continue;

			const teams = parsed.teams.filter(isObject) as Required<RawTeam>[];

			if (teams.length === 0) continue;

			const durationSeconds = parseDuration(parsed.meta?.game_time ?? null);

			games.push({
				id: path.parse(entry.name).name,
				path: filePath,
				meta: {
					result: parsed.meta?.result ?? null,
					map: parsed.meta?.map ?? null,
					queue: parsed.meta?.queue ?? null,
					game_time: parsed.meta?.game_time ?? null,
					date: parsed.meta?.date ?? null,
					game_id: parsed.meta?.game_id ?? null
				},
				teams,
				players: teams.flatMap((team) => (Array.isArray(team.players) ? team.players : [])),
				durationSeconds
			});
		} catch (error) {
			console.warn(`[stats-aggregator] Failed to parse ${filePath}:`, error);
		}
	}

	return games.sort((a, b) => {
		const dateA = Date.parse(a.meta.date ?? '');
		const dateB = Date.parse(b.meta.date ?? '');

		if (Number.isFinite(dateA) && Number.isFinite(dateB)) {
			return dateB - dateA;
		}

		return b.id.localeCompare(a.id);
	});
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

export async function loadStats(): Promise<StatsPageData> {
	const games = await loadGamesFromDisk();

	if (!games.length) {
		return {
			overviewMetrics: DEFAULT_OVERVIEW,
			teamSummaries: [],
			playerHighlights: [],
			championAnalytics: [],
			matchTimeline: [],
			totalGames: 0,
			lastUpdated: null
		};
	}

	const totalGames = games.length;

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
			const teamName = team.name ?? `Team ${index + 1}`;
			const teamAccumulator =
				teamAccumulators.get(teamName) ??
				teamAccumulators
					.set(teamName, {
						name: teamName,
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
				const { kills: playerKills, deaths: playerDeaths, assists: playerAssists } = parseKda(player.combat?.kda);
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

				accumulator.teams.add(team.name ?? 'Unknown Team');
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
				accumulator.championCounts.set(champion, (accumulator.championCounts.get(champion) ?? 0) + 1);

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
							totalDamageToChamps: 0
						})
						.get(champion)!;

				championAccumulator.picks += 1;
				championAccumulator.totalDamageToChamps += damageToChamps;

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
							totalDamageToChamps: 0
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
					? `${winner.name ?? 'Team A'} ${winner.kills_deaths_assists?.[0] ?? 0} – ${
							loser.kills_deaths_assists?.[0] ?? 0
						} ${loser.name ?? 'Team B'}`
					: `${winner?.name ?? 'Team'} victory`,
			result: winner?.name ?? 'Victory',
			keyMoment: null,
			date: game.meta.date ?? '—',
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

	const playerHighlights: PlayerHighlight[] = Array.from(playerAccumulators.values())
		.map((player) => {
			const gamesPlayed = Math.max(1, player.games);
			const durationMinutes = player.totalDurationSeconds / 60;
			const csPerMinute = durationMinutes > 0 ? player.totalCs / durationMinutes : 0;
			const averageDamageShare =
				player.damageShareSamples > 0 ? player.damageShareSum / player.damageShareSamples : 0;
			const kdaNumeric = player.deaths === 0 ? player.kills + player.assists : (player.kills + player.assists) / Math.max(1, player.deaths);
			const signatureChampion =
				Array.from(player.championCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';

			return {
				name: player.name,
				team: Array.from(player.teams).join(', '),
				games: player.games,
				kda: player.deaths === 0 ? 'Perfect' : kdaNumeric.toFixed(1),
				kdaNumeric,
				winRate: formatPercent(player.wins / gamesPlayed),
				damageShare: formatPercent(averageDamageShare),
				csPerMin: csPerMinute.toFixed(1),
				wardsPlaced: (player.totalWardsPlaced / gamesPlayed).toFixed(1),
				signature: signatureChampion,
				damagePerGame: formatNumber(player.totalDamageToChamps / gamesPlayed, { decimals: 0, compact: true })
			};
		})
		.sort((a, b) => (b.kdaNumeric ?? 0) - (a.kdaNumeric ?? 0))
		.slice(0, 12)
		.map(({ kdaNumeric, ...rest }) => rest);

	const championAnalytics: ChampionAnalyticsEntry[] = Array.from(championAccumulators.values())
		.map((champion) => {
			const pickRate = totalPickOccurrences > 0 ? champion.picks / totalPickOccurrences : 0;
			const banRate = totalGames > 0 ? champion.bans / totalGames : 0;
			const winRate = champion.picks > 0 ? champion.wins / champion.picks : 0;

			const hot = winRate >= 0.6 || pickRate >= 0.12 || banRate >= 0.25;

			return {
				champion: champion.champion,
				pickRate: formatPercent(pickRate),
				banRate: formatPercent(banRate),
				winRate: champion.picks > 0 ? formatPercent(winRate) : '—',
				games: champion.picks,
				primaryRole: '—',
				hot
			};
		})
		.sort((a, b) => b.games - a.games || b.pickRate.localeCompare(a.pickRate));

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
						note: `Damage share ${formatPercent(avgShare)} · ${kdaLabel === 'Perfect' ? 'Perfect KDA' : `KDA ${kdaLabel}`}`
					};
				})
				.sort((a, b) => b.avgShare - a.avgShare || b.kda - a.kda)
				.slice(0, 3)
				.map(({ name, note }) => ({ name, note }));

			return {
				name: team.name,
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
		matchTimeline,
		totalGames,
		lastUpdated
	};
}
