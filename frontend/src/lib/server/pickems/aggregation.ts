type MaybeNumber = number | null | undefined;

export type ValueSample = {
	value: number;
	timestamp: number;
};

export type ChampionStats = {
	picks: number;
	wins: number;
	losses: number;
	bans: number;
	kills: number;
};

export type PlayerStats = {
	games: number;
	wins: number;
	kills: number;
	deaths: number;
	assists: number;
	firstBloods: number;
	champions: Set<string>;
	maxKillsSingle: ValueSample;
	maxObjectiveDamage: ValueSample;
	maxDamageSingle: ValueSample;
	maxWardsDestroyed: ValueSample;
	maxAssistsSingle: ValueSample;
	maxGoldSingle: ValueSample;
	maxPentakill: ValueSample | null;
	pentakillEvents: number[];
};

export type TeamStats = {
	games: number;
	wins: number;
	kills: number;
	dragons: number;
	barons: number;
	towers: number;
	champions: Set<string>;
	longestGame: ValueSample;
	shortestGame: ValueSample;
};

export type EventStats = {
	totalPentakills: number;
	pentakillEvents: Array<{ player: string; timestamp: number }>;
	sideWins: { blue: number; red: number };
	sideDragons: { blue: number; red: number };
	longestGameSeconds: number;
	shortestGameSeconds: number;
	totalTowers: number;
};

export type AggregatedTournamentStats = {
	champions: Map<string, ChampionStats>;
	players: Map<string, PlayerStats>;
	teams: Map<string, TeamStats>;
	event: EventStats;
};

const OBJECTIVE_INDEXES = {
	towers: 0,
	inhibitors: 1,
	barons: 2,
	dragons: 3,
	heralds: 4,
	elders_or_grubs: 5
} as const;

export function formatDisplayName(value: string | null | undefined, fallback = ''): string {
	if (typeof value !== 'string') return fallback.trim();
	return value.trim();
}

export function stripTagline(value: string | null | undefined): string {
	if (typeof value !== 'string') return '';
	const [name] = value.split('#');
	return name.trim();
}

export function formatPlayerName(value: string | null | undefined, fallback = ''): string {
	const base = stripTagline(value);
	return base.length ? base : fallback.trim();
}

export function normalizeKey(value: string | null | undefined): string {
	return formatDisplayName(value).toLowerCase();
}

export function aggregateTournamentGames(games: any[]): AggregatedTournamentStats {
	const champions = new Map<string, ChampionStats>();
	const players = new Map<string, PlayerStats>();
	const teams = new Map<string, TeamStats>();
	const event: EventStats = {
		totalPentakills: 0,
		pentakillEvents: [],
		sideWins: { blue: 0, red: 0 },
		sideDragons: { blue: 0, red: 0 },
		longestGameSeconds: 0,
		shortestGameSeconds: Number.POSITIVE_INFINITY,
		totalTowers: 0
	};

	games.forEach((game, index) => {
		const winnerName = typeof game.meta?.result === 'string' ? game.meta.result : null;
		const durationSeconds = parseGameDuration(game.meta?.game_time);
		const timestamp = parseDateValue(game.meta?.date, index);

		if (durationSeconds > event.longestGameSeconds) {
			event.longestGameSeconds = durationSeconds;
		}
		if (durationSeconds > 0 && durationSeconds < event.shortestGameSeconds) {
			event.shortestGameSeconds = durationSeconds;
		}

		const teamsInGame = Array.isArray(game.teams) ? game.teams : [];
		teamsInGame.forEach((teamRaw: any, teamIndex: number) => {
			const teamName = formatDisplayName(teamRaw?.name, `Team ${teamIndex + 1}`);
			const objectives = mapObjectives(teamRaw?.objectives_from_scoreboard_order);
			const side = deriveSide(teamRaw?.name);

			event.totalTowers += objectives.towers;
			if (side) {
				if (winnerName && normalizeKey(winnerName) === normalizeKey(teamRaw?.name)) {
					event.sideWins[side] += 1;
				}
				event.sideDragons[side] += objectives.dragons;
			}

			const teamStats =
				teams.get(teamName) ??
				teams
					.set(teamName, {
						games: 0,
						wins: 0,
						kills: 0,
						dragons: 0,
						barons: 0,
						towers: 0,
						champions: new Set<string>(),
						longestGame: { value: 0, timestamp },
						shortestGame: { value: Number.POSITIVE_INFINITY, timestamp }
					})
					.get(teamName)!;

			teamStats.games += 1;
			if (winnerName && normalizeKey(winnerName) === normalizeKey(teamRaw?.name)) {
				teamStats.wins += 1;
			}
			const kills = Number(teamRaw?.kills_deaths_assists?.[0] ?? 0);
			teamStats.kills += kills;
			teamStats.dragons += objectives.dragons;
			teamStats.barons += objectives.barons;
			teamStats.towers += objectives.towers;
			if (durationSeconds > teamStats.longestGame.value) {
				teamStats.longestGame = { value: durationSeconds, timestamp };
			}
			if (durationSeconds > 0 && durationSeconds < teamStats.shortestGame.value) {
				teamStats.shortestGame = { value: durationSeconds, timestamp };
			}

			const bans = Array.isArray(teamRaw?.bans) ? teamRaw.bans : [];
			bans.forEach((ban: unknown) => {
				const championName = formatDisplayName(typeof ban === 'string' ? ban : null);
				if (!championName) return;
				const champStats =
					champions.get(championName) ??
					champions
						.set(championName, {
							picks: 0,
							wins: 0,
							losses: 0,
							bans: 0,
							kills: 0
						})
						.get(championName)!;
				champStats.bans += 1;
			});

			const teamPlayers = Array.isArray(teamRaw?.players) ? teamRaw.players : [];
			teamPlayers.forEach((playerRaw: any) => {
				const playerName = formatPlayerName(playerRaw?.summoner, 'Unknown Summoner');
				const championName = formatDisplayName(playerRaw?.champion, 'Unknown Champion');
				const { kills: playerKills, deaths: playerDeaths, assists: playerAssists } = parseKda(
					playerRaw?.combat?.kda
				);
				const firstBlood = Boolean(playerRaw?.misc?.first_blood);
				const largestMultiKill = Number(playerRaw?.combat?.largest_multi_kill ?? 0);
				const objectiveDamage = Number(playerRaw?.damage_dealt?.total_damage_to_objectives ?? 0);
				const totalDamage = Number(playerRaw?.damage_dealt?.total_to_champions ?? 0);
				const wardsDestroyed = Number(playerRaw?.vision?.wards_destroyed ?? 0);
				const assistsSingle = playerAssists;
				const goldEarned = Number(playerRaw?.income_and_minions?.gold_earned ?? 0);

				const champStats =
					champions.get(championName) ??
					champions
						.set(championName, {
							picks: 0,
							wins: 0,
							losses: 0,
							bans: 0,
							kills: 0
						})
						.get(championName)!;
				champStats.picks += 1;
				champStats.kills += playerKills;
				if (winnerName && normalizeKey(winnerName) === normalizeKey(teamRaw?.name)) {
					champStats.wins += 1;
				} else {
					champStats.losses += 1;
				}

				const playerStats =
					players.get(playerName) ??
					players
						.set(playerName, {
							games: 0,
							wins: 0,
							kills: 0,
							deaths: 0,
							assists: 0,
							firstBloods: 0,
							champions: new Set<string>(),
							maxKillsSingle: { value: 0, timestamp },
							maxObjectiveDamage: { value: 0, timestamp },
							maxDamageSingle: { value: 0, timestamp },
							maxWardsDestroyed: { value: 0, timestamp },
							maxAssistsSingle: { value: 0, timestamp },
							maxGoldSingle: { value: 0, timestamp },
							maxPentakill: null,
							pentakillEvents: []
						})
						.get(playerName)!;

				playerStats.games += 1;
				if (winnerName && normalizeKey(winnerName) === normalizeKey(teamRaw?.name)) {
					playerStats.wins += 1;
				}
				playerStats.kills += playerKills;
				playerStats.deaths += playerDeaths;
				playerStats.assists += playerAssists;
				playerStats.champions.add(championName);
				if (firstBlood) {
					playerStats.firstBloods += 1;
				}
				if (playerKills > playerStats.maxKillsSingle.value) {
					playerStats.maxKillsSingle = { value: playerKills, timestamp };
				}
				if (objectiveDamage > playerStats.maxObjectiveDamage.value) {
					playerStats.maxObjectiveDamage = { value: objectiveDamage, timestamp };
				}
				if (totalDamage > playerStats.maxDamageSingle.value) {
					playerStats.maxDamageSingle = { value: totalDamage, timestamp };
				}
				if (wardsDestroyed > playerStats.maxWardsDestroyed.value) {
					playerStats.maxWardsDestroyed = { value: wardsDestroyed, timestamp };
				}
				if (assistsSingle > playerStats.maxAssistsSingle.value) {
					playerStats.maxAssistsSingle = { value: assistsSingle, timestamp };
				}
				if (goldEarned > playerStats.maxGoldSingle.value) {
					playerStats.maxGoldSingle = { value: goldEarned, timestamp };
				}
				if (largestMultiKill >= 5) {
					playerStats.pentakillEvents.push(timestamp);
					event.totalPentakills += 1;
					event.pentakillEvents.push({ player: playerName, timestamp });
					if (!playerStats.maxPentakill || timestamp < playerStats.maxPentakill.timestamp) {
						playerStats.maxPentakill = { value: largestMultiKill, timestamp };
					}
				}

				teamStats.champions.add(championName);
			});
		});
	});

	return { champions, players, teams, event };
}

function parseKda(value: unknown): { kills: number; deaths: number; assists: number } {
	const [kills, deaths, assists] = String(value ?? '0/0/0')
		.split('/')
		.map((part) => Number(part) || 0);
	return { kills, deaths, assists };
}

function parseGameDuration(value: unknown): number {
	if (typeof value !== 'string') return 0;
	const parts = value.split(':').map((part) => Number(part) || 0);
	if (parts.length === 2) {
		return parts[0] * 60 + parts[1];
	}
	if (parts.length === 3) {
		return parts[0] * 3600 + parts[1] * 60 + parts[2];
	}
	return 0;
}

function parseDateValue(value: unknown, fallback: number): number {
	if (typeof value === 'string') {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed)) {
			return parsed;
		}
	}
	return Date.now() + fallback;
}

function mapObjectives(raw: unknown): { towers: number; dragons: number; barons: number } {
	const arr = Array.isArray(raw) ? raw : [];
	return {
		towers: Number(arr[OBJECTIVE_INDEXES.towers] ?? 0),
		dragons: Number(arr[OBJECTIVE_INDEXES.dragons] ?? 0),
		barons: Number(arr[OBJECTIVE_INDEXES.barons] ?? 0)
	};
}

function deriveSide(value: string | null | undefined): 'blue' | 'red' | null {
	const normalized = value?.toLowerCase() ?? '';
	if (normalized.includes('blue')) return 'blue';
	if (normalized.includes('red')) return 'red';
	return null;
}
