import { listGames } from '$lib/server/mongo/games-repository';
import {
	getPickEmTemplate,
	upsertPickEmTemplate
} from '$lib/server/mongo/pickems-repository';
import {
	listTournamentUserPickems,
	overwriteUserPickems,
	type TournamentUserPickemSnapshot
} from '$lib/server/mongo/users-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import type {
	CrystalBallQuestionTemplate,
	PickEmTemplateDocument,
	UserPickems,
	UserCrystalBallAnswer
} from '$lib/types/pickems';
import type { PickemComputationJob } from './computation-queue';

type QuestionOutcome = {
	rankings: string[];
	rankingKeys: string[];
	optionId?: string | null;
	value?: number | string | null;
	detail?: string | null;
};

type ChampionStats = {
	picks: number;
	wins: number;
	losses: number;
	bans: number;
	kills: number;
};

type PlayerStats = {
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

type TeamStats = {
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

type ValueSample = {
	value: number;
	timestamp: number;
};

type EventStats = {
	totalPentakills: number;
	pentakillEvents: Array<{ player: string; timestamp: number }>;
	sideWins: { blue: number; red: number };
	sideDragons: { blue: number; red: number };
	longestGameSeconds: number;
	shortestGameSeconds: number;
	totalTowers: number;
};

type AggregatedTournamentStats = {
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

const RANK_TIER_MULTIPLIERS = [1, 0.8, 0.6, 0.4, 0.2];

export async function runPickemComputation(job: PickemComputationJob): Promise<void> {
	const { collectionId, tournamentId } = job;
	let template =
		(await getPickEmTemplate(collectionId, tournamentId)) ??
		createDefaultPickemTemplate(collectionId, tournamentId);

	try {
		const questionMap = buildQuestionMap(template);
		const games = await listGames(collectionId, {
			scope: 'tournament',
			tournamentId
		});

		if (!games.length) {
			console.warn(
				`[pickems] no games found for ${collectionId}/${tournamentId}; marking computation as complete`
			);
			template = await upsertPickEmTemplate({
				...template,
				computationStatus: 'completed',
				computationCompletedAt: new Date().toISOString(),
				computationError: 'No games available for this tournament.',
				updatedAt: new Date()
			});
			return;
		}

		const aggregates = aggregateTournamentGames(games);
		const outcomes = computeQuestionOutcomes(questionMap, aggregates);
		const participants = await listTournamentUserPickems(collectionId, tournamentId);
		const updatedUsers = await scoreParticipants(
			participants,
			collectionId,
			tournamentId,
			outcomes,
			questionMap
		);

		const completedAt = new Date().toISOString();
		await upsertPickEmTemplate({
			...template,
			computationStatus: 'completed',
			computationCompletedAt: completedAt,
			computationError: null,
			computedResults: {
				lastUpdatedAt: completedAt,
				questions: Object.fromEntries(
					Array.from(outcomes.entries()).map(([questionId, outcome]) => [
						questionId,
						{
							winners: outcome.rankings.slice(0, 1),
							rankings: outcome.rankings,
							optionId: outcome.optionId ?? null,
							value: outcome.value ?? null,
							detail: outcome.detail ?? null
						}
					])
				)
			},
			updatedAt: new Date()
		});

		console.info(
			`[pickems] computation finished for ${collectionId}/${tournamentId} (updated ${updatedUsers} participants)`
		);
	} catch (error) {
		await upsertPickEmTemplate({
			...template,
			computationStatus: 'idle',
			computationError: error instanceof Error ? error.message : 'PickEms computation failed.',
			updatedAt: new Date()
		});
		throw error;
	}
}

function buildQuestionMap(template: PickEmTemplateDocument): Map<string, CrystalBallQuestionTemplate> {
	const map = new Map<string, CrystalBallQuestionTemplate>();
	const sections = template.crystalBall?.sections ?? [];
	for (const section of sections) {
		for (const question of section.questions ?? []) {
			map.set(question.questionId, question);
		}
	}
	return map;
}

function aggregateTournamentGames(games: any[]): AggregatedTournamentStats {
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
						longestGame: { value: 0, timestamp: 0 },
						shortestGame: { value: Number.POSITIVE_INFINITY, timestamp: 0 }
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
				const playerName = formatDisplayName(playerRaw?.summoner, 'Unknown Summoner');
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
							maxKillsSingle: { value: 0, timestamp: 0 },
							maxObjectiveDamage: { value: 0, timestamp: 0 },
							maxDamageSingle: { value: 0, timestamp: 0 },
							maxWardsDestroyed: { value: 0, timestamp: 0 },
							maxAssistsSingle: { value: 0, timestamp: 0 },
							maxGoldSingle: { value: 0, timestamp: 0 },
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

function computeQuestionOutcomes(
	questions: Map<string, CrystalBallQuestionTemplate>,
	stats: AggregatedTournamentStats
): Map<string, QuestionOutcome> {
	const outcomes = new Map<string, QuestionOutcome>();

	const championList = Array.from(stats.champions.entries());
	const playerList = Array.from(stats.players.entries());
	const teamList = Array.from(stats.teams.entries());

	const championMostPickedList = championList
		.filter(([, data]) => data.picks > 0)
		.sort((a, b) => {
			if (b[1].picks !== a[1].picks) return b[1].picks - a[1].picks;
			return a[0].localeCompare(b[0]);
		});
	const championMostPickedOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostPickedList),
		{ value: championMostPickedList[0]?.[1].picks ?? null }
	);
	if (championMostPickedOutcome) {
		outcomes.set('champion-most-picked', championMostPickedOutcome);
	}

	const championMostBannedList = championList
		.filter(([, data]) => data.bans > 0)
		.sort((a, b) => {
			if (b[1].bans !== a[1].bans) return b[1].bans - a[1].bans;
			return a[0].localeCompare(b[0]);
		});
	const championMostBannedOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostBannedList),
		{ value: championMostBannedList[0]?.[1].bans ?? null }
	);
	if (championMostBannedOutcome) {
		outcomes.set('champion-most-banned', championMostBannedOutcome);
	}

	const championHighestWinRateList = championList
		.filter(([, data]) => data.picks >= 5)
		.sort((a, b) => {
			const winRateA = a[1].picks > 0 ? a[1].wins / a[1].picks : 0;
			const winRateB = b[1].picks > 0 ? b[1].wins / b[1].picks : 0;
			if (winRateB !== winRateA) return winRateB - winRateA;
			return b[1].picks - a[1].picks;
		});
	const championHighestWinRateOutcome = createOutcome(
		buildRankingEntriesFromPairs(championHighestWinRateList),
		{
			value:
				championHighestWinRateList[0]?.[1].picks > 0
					? championHighestWinRateList[0][1].wins / championHighestWinRateList[0][1].picks
					: null
		}
	);
	if (championHighestWinRateOutcome) {
		outcomes.set('champion-highest-winrate', championHighestWinRateOutcome);
	}

	const championLowestWinRateList = championList
		.filter(([, data]) => data.picks >= 5)
		.sort((a, b) => {
			const winRateA = a[1].picks > 0 ? a[1].wins / a[1].picks : 0;
			const winRateB = b[1].picks > 0 ? b[1].wins / b[1].picks : 0;
			if (winRateA !== winRateB) return winRateA - winRateB;
			return b[1].picks - a[1].picks;
		});
	const championLowestWinRateOutcome = createOutcome(
		buildRankingEntriesFromPairs(championLowestWinRateList),
		{
			value:
				championLowestWinRateList[0]?.[1].picks > 0
					? championLowestWinRateList[0][1].wins / championLowestWinRateList[0][1].picks
					: null
		}
	);
	if (championLowestWinRateOutcome) {
		outcomes.set('champion-lowest-winrate', championLowestWinRateOutcome);
	}

	const championMostKillsList = championList
		.filter(([, data]) => data.kills > 0)
		.sort((a, b) => {
			if (b[1].kills !== a[1].kills) return b[1].kills - a[1].kills;
			return a[0].localeCompare(b[0]);
		});
	const championMostKillsOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostKillsList),
		{ value: championMostKillsList[0]?.[1].kills ?? null }
	);
	if (championMostKillsOutcome) {
		outcomes.set('champion-most-kills', championMostKillsOutcome);
	}

	const playerHighestKdaList = playerList
		.filter(([, data]) => data.games > 0)
		.sort((a, b) => {
			const ratioA = (a[1].kills + a[1].assists) / Math.max(1, a[1].deaths);
			const ratioB = (b[1].kills + b[1].assists) / Math.max(1, b[1].deaths);
			if (ratioB !== ratioA) return ratioB - ratioA;
			return b[1].kills - a[1].kills;
		});
	const playerHighestKdaOutcome = createOutcome(buildRankingEntriesFromPairs(playerHighestKdaList), {
		value:
			playerHighestKdaList[0]
				? (playerHighestKdaList[0][1].kills + playerHighestKdaList[0][1].assists) /
					Math.max(1, playerHighestKdaList[0][1].deaths)
				: null
	});
	if (playerHighestKdaOutcome) {
		outcomes.set('player-highest-kda', playerHighestKdaOutcome);
	}

	const playerMostUniqueChampionsList = playerList
		.filter(([, data]) => data.champions.size > 0)
		.sort((a, b) => {
			if (b[1].champions.size !== a[1].champions.size) {
				return b[1].champions.size - a[1].champions.size;
			}
			return a[0].localeCompare(b[0]);
		});
	const playerMostUniqueOutcome = createOutcome(
		buildRankingEntriesFromPairs(playerMostUniqueChampionsList),
		{ value: playerMostUniqueChampionsList[0]?.[1].champions.size ?? null }
	);
	if (playerMostUniqueOutcome) {
		outcomes.set('player-most-different-champions', playerMostUniqueOutcome);
	}

	const pentakillPlayers = stats.event.pentakillEvents
		.slice()
		.sort((a, b) => a.timestamp - b.timestamp)
		.map((entry) => entry.player);
	const uniquePentakillPlayers: string[] = [];
	const seenPentakillPlayers = new Set<string>();
	for (const name of pentakillPlayers) {
		const key = normalizeKey(name);
		if (seenPentakillPlayers.has(key)) continue;
		seenPentakillPlayers.add(key);
		uniquePentakillPlayers.push(name);
		if (uniquePentakillPlayers.length >= 5) break;
	}
	const pentakillOutcome = createOutcome(
		uniquePentakillPlayers.map((player) => ({ label: player, key: player }))
	);
	if (pentakillOutcome) {
		outcomes.set('player-first-pentakill', pentakillOutcome);
	}

	const playerMostFirstBloodsList = playerList
		.filter(([, data]) => data.firstBloods > 0)
		.sort((a, b) => {
			if (b[1].firstBloods !== a[1].firstBloods) {
				return b[1].firstBloods - a[1].firstBloods;
			}
			return a[0].localeCompare(b[0]);
		});
	const playerMostFirstBloodsOutcome = createOutcome(
		buildRankingEntriesFromPairs(playerMostFirstBloodsList),
		{ value: playerMostFirstBloodsList[0]?.[1].firstBloods ?? null }
	);
	if (playerMostFirstBloodsOutcome) {
		outcomes.set('player-most-first-bloods', playerMostFirstBloodsOutcome);
	}

	addSingleGameOutcome(outcomes, 'player-most-kills-single-game', playerList, (stats) => stats.maxKillsSingle);
	addSingleGameOutcome(
		outcomes,
		'player-most-objective-damage-single-game',
		playerList,
		(stats) => stats.maxObjectiveDamage
	);
	addSingleGameOutcome(
		outcomes,
		'player-most-total-damage-single-game',
		playerList,
		(stats) => stats.maxDamageSingle
	);
	addSingleGameOutcome(
		outcomes,
		'player-most-wards-destroyed-single-game',
		playerList,
		(stats) => stats.maxWardsDestroyed
	);
	addSingleGameOutcome(
		outcomes,
		'player-most-assists-single-game',
		playerList,
		(stats) => stats.maxAssistsSingle
	);
	addSingleGameOutcome(
		outcomes,
		'player-most-gold-earned-single-game',
		playerList,
		(stats) => stats.maxGoldSingle
	);

	const teamMostUniqueChampionsList = teamList
		.filter(([, data]) => data.champions.size > 0)
		.sort((a, b) => {
			if (b[1].champions.size !== a[1].champions.size) {
				return b[1].champions.size - a[1].champions.size;
			}
			return a[0].localeCompare(b[0]);
		});
	const teamMostUniqueOutcome = createOutcome(
		buildRankingEntriesFromPairs(teamMostUniqueChampionsList),
		{ value: teamMostUniqueChampionsList[0]?.[1].champions.size ?? null }
	);
	if (teamMostUniqueOutcome) {
		outcomes.set('team-most-unique-champions', teamMostUniqueOutcome);
	}

	addTeamDurationOutcome(outcomes, 'team-longest-game', teamList, (stats) => stats.longestGame, false);
	addTeamDurationOutcome(outcomes, 'team-shortest-game', teamList, (stats) => stats.shortestGame, true);

	const teamMostKillsList = teamList
		.filter(([, data]) => data.kills > 0)
		.sort((a, b) => {
			if (b[1].kills !== a[1].kills) return b[1].kills - a[1].kills;
			return a[0].localeCompare(b[0]);
		});
	const teamMostKillsOutcome = createOutcome(buildRankingEntriesFromPairs(teamMostKillsList), {
		value: teamMostKillsList[0]?.[1].kills ?? null
	});
	if (teamMostKillsOutcome) {
		outcomes.set('team-most-kills', teamMostKillsOutcome);
	}

	const teamMostObjectivesList = teamList
		.filter(([, data]) => data.dragons + data.barons > 0)
		.sort((a, b) => {
			const diff = b[1].dragons + b[1].barons - (a[1].dragons + a[1].barons);
			if (diff !== 0) return diff;
			return a[0].localeCompare(b[0]);
		});
	const teamMostObjectivesOutcome = createOutcome(
		buildRankingEntriesFromPairs(teamMostObjectivesList),
		{ value: teamMostObjectivesList[0] ? teamMostObjectivesList[0][1].dragons + teamMostObjectivesList[0][1].barons : null }
	);
	if (teamMostObjectivesOutcome) {
		outcomes.set('team-most-objectives', teamMostObjectivesOutcome);
	}

	const totalPentakillsOutcome = createRangeOutcome(
		'event-total-pentakills',
		questions,
		stats.event.totalPentakills
	);
	if (totalPentakillsOutcome) {
		outcomes.set('event-total-pentakills', totalPentakillsOutcome);
	}
	const sideWinsOutcome = createSideOutcome('event-side-more-wins', stats.event.sideWins);
	if (sideWinsOutcome) {
		outcomes.set('event-side-more-wins', sideWinsOutcome);
	}
	const sideDragonsOutcome = createSideOutcome('event-side-more-dragons', stats.event.sideDragons);
	if (sideDragonsOutcome) {
		outcomes.set('event-side-more-dragons', sideDragonsOutcome);
	}
	const longestGameOutcome = createTimeOutcome(
		'event-longest-game-time',
		questions,
		stats.event.longestGameSeconds
	);
	if (longestGameOutcome) {
		outcomes.set('event-longest-game-time', longestGameOutcome);
	}
	const totalTowersOutcome = createRangeOutcome(
		'event-total-towers',
		questions,
		stats.event.totalTowers
	);
	if (totalTowersOutcome) {
		outcomes.set('event-total-towers', totalTowersOutcome);
	}

	return new Map(Array.from(outcomes.entries()).filter(([, outcome]) => Boolean(outcome)));
}

type RankingEntry = { label: string; key?: string };

function buildRankingEntriesFromPairs<T>(pairs: Array<[string, T]>, limit = 5): RankingEntry[] {
	return pairs.slice(0, limit).map(([label]) => ({ label, key: label }));
}

function createOutcome(
	rankingEntries: RankingEntry[],
	extras: { optionId?: string | null; value?: number | string | null; detail?: string | null } = {}
): QuestionOutcome | undefined {
	if (!rankingEntries.length) return undefined;
	return {
		rankings: rankingEntries.map((entry) => entry.label),
		rankingKeys: rankingEntries.map((entry) => normalizeKey(entry.key ?? entry.label)),
		optionId: extras.optionId ?? null,
		value: extras.value ?? null,
		detail: extras.detail ?? null
	};
}

function addSingleGameOutcome(
	outcomes: Map<string, QuestionOutcome>,
	questionId: string,
	playerList: Array<[string, PlayerStats]>,
	selector: (stats: PlayerStats) => ValueSample
) {
	const sorted = playerList
		.filter(([, stats]) => selector(stats).value > 0)
		.sort((a, b) => {
			const sampleA = selector(a[1]);
			const sampleB = selector(b[1]);
			if (sampleB.value !== sampleA.value) return sampleB.value - sampleA.value;
			return sampleA.timestamp - sampleB.timestamp;
		});
	const rankingEntries = sorted.slice(0, 5).map(([name]) => ({ label: name, key: name }));
	if (rankingEntries.length) {
		const outcome = createOutcome(rankingEntries, { value: selector(sorted[0][1]).value });
		if (outcome) outcomes.set(questionId, outcome);
	}
}

function addTeamDurationOutcome(
	outcomes: Map<string, QuestionOutcome>,
	questionId: string,
	teamList: Array<[string, TeamStats]>,
	selector: (stats: TeamStats) => ValueSample,
	ascending: boolean
) {
	const sorted = teamList
		.filter(([, stats]) => selector(stats).value > 0 && Number.isFinite(selector(stats).value))
		.sort((a, b) => {
			const valueA = selector(a[1]).value;
			const valueB = selector(b[1]).value;
			if (valueA === valueB) return selector(a[1]).timestamp - selector(b[1]).timestamp;
			return ascending ? valueA - valueB : valueB - valueA;
		});
	const rankingEntries = sorted.slice(0, 5).map(([name]) => ({ label: name, key: name }));
	if (rankingEntries.length) {
		const outcome = createOutcome(rankingEntries, { value: selector(sorted[0][1]).value });
		if (outcome) outcomes.set(questionId, outcome);
	}
}

function createRangeOutcome(
	questionId: string,
	questions: Map<string, CrystalBallQuestionTemplate>,
	value: number
): QuestionOutcome | undefined {
	const question = questions.get(questionId);
	if (!question || !question.options?.length) return undefined;

	const matching = question.options.find((option) => optionMatchesRange(option.optionId, value));
	if (!matching) return undefined;

	return createOutcome([{ label: matching.label, key: matching.optionId }], {
		optionId: matching.optionId,
		value,
		detail: matching.label
	});
}

function createTimeOutcome(
	questionId: string,
	questions: Map<string, CrystalBallQuestionTemplate>,
	seconds: number
): QuestionOutcome | undefined {
	const question = questions.get(questionId);
	if (!question || !question.options?.length) return undefined;
	const matching = question.options.find((option) => timeOptionMatches(option.optionId, seconds));
	if (!matching) return undefined;
	return createOutcome([{ label: matching.label, key: matching.optionId }], {
		optionId: matching.optionId,
		value: seconds,
		detail: matching.label
	});
}

function createSideOutcome(
	questionId: string,
	sideTotals: { blue: number; red: number }
): QuestionOutcome | undefined {
	const entries = [
		{ label: 'Blue Side', key: 'blue', value: sideTotals.blue ?? 0 },
		{ label: 'Red Side', key: 'red', value: sideTotals.red ?? 0 }
	];
	if ((sideTotals.blue ?? 0) === (sideTotals.red ?? 0)) {
		entries.push({ label: 'Tie', key: 'tie', value: sideTotals.blue ?? 0 });
	}
	entries.sort((a, b) => b.value - a.value);
	return createOutcome(
		entries.map((entry) => ({ label: entry.label, key: entry.key })),
		{ optionId: entries[0]?.key ?? null, value: entries[0]?.key ?? null }
	);
}

async function scoreParticipants(
	participants: TournamentUserPickemSnapshot[],
	collectionId: string,
	tournamentId: string,
	outcomes: Map<string, QuestionOutcome>,
	questions: Map<string, CrystalBallQuestionTemplate>
): Promise<number> {
	let updated = 0;
	const now = new Date().toISOString();

	for (const participant of participants) {
		const updatedPickems = applyScoresToPickems(
			participant.pickems,
			collectionId,
			tournamentId,
			outcomes,
			questions,
			now
		);
		if (updatedPickems) {
			await overwriteUserPickems(participant.userId, updatedPickems);
			updated += 1;
		}
	}

	return updated;
}

function applyScoresToPickems(
	pickems: UserPickems,
	collectionId: string,
	tournamentId: string,
	outcomes: Map<string, QuestionOutcome>,
	questions: Map<string, CrystalBallQuestionTemplate>,
	evaluatedAt: string
): UserPickems | null {
	let changed = false;
	const collectionEntry = pickems.find((entry) => entry.collectionId === collectionId);
	if (!collectionEntry) return null;
	const tournamentEntry = collectionEntry.tournaments.find(
		(entry) => entry.tournamentId === tournamentId
	);
	if (!tournamentEntry?.crystalBall) return null;

	const answers = tournamentEntry.crystalBall.answers ?? [];
	for (const answer of answers) {
		const question = questions.get(answer.questionId);
		const outcome = outcomes.get(answer.questionId);
		if (!question || !outcome) continue;

		const awardedPoints = calculatePointsForAnswer(answer, outcome, question.points);
		if ((answer.pointsAwarded ?? 0) !== awardedPoints) {
			answer.pointsAwarded = awardedPoints;
			changed = true;
		}

		const nextComputed = {
			winners: outcome.rankings.slice(0, 1),
			rankings: outcome.rankings,
			optionId: outcome.optionId ?? null,
			value: outcome.value ?? null,
			detail: outcome.detail ?? null,
			evaluatedAt
		};
		const prevComputed =
			answer.metadata && typeof answer.metadata === 'object'
				? (answer.metadata as Record<string, unknown>).computed
				: undefined;

		if (JSON.stringify(prevComputed) !== JSON.stringify(nextComputed)) {
			answer.metadata = {
				...(answer.metadata ?? {}),
				computed: nextComputed
			};
			changed = true;
		}
	}

	if (changed) {
		tournamentEntry.crystalBall.lastUpdatedAt = evaluatedAt;
		return pickems;
	}

	return null;
}

function calculatePointsForAnswer(
	answer: UserCrystalBallAnswer,
	outcome: QuestionOutcome,
	maxPoints: number
): number {
	const selections = Array.isArray(answer.answerIds) ? answer.answerIds : [];
	if (!selections.length || !outcome.rankingKeys.length) return 0;

	const rankIndexes = selections
		.map((selection) => outcome.rankingKeys.indexOf(normalizeKey(selection)))
		.filter((index): index is number => index >= 0);
	if (!rankIndexes.length) return 0;

	const bestRank = Math.min(...rankIndexes);
	return awardPointsForRank(maxPoints, bestRank);
}

function awardPointsForRank(maxPoints: number, rankIndex: number): number {
	if (rankIndex < 0 || rankIndex >= RANK_TIER_MULTIPLIERS.length) return 0;
	const tierMultiplier = RANK_TIER_MULTIPLIERS[rankIndex];
	return Math.round(maxPoints * tierMultiplier);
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

function formatDisplayName(value: string | null | undefined, fallback = ''): string {
	if (typeof value !== 'string') return fallback.trim();
	return value.trim();
}

function normalizeKey(value: string | null | undefined): string {
	return formatDisplayName(value).toLowerCase();
}

function deriveSide(value: string | null | undefined): 'blue' | 'red' | null {
	const normalized = value?.toLowerCase() ?? '';
	if (normalized.includes('blue')) return 'blue';
	if (normalized.includes('red')) return 'red';
	return null;
}

function optionMatchesRange(optionId: string, value: number): boolean {
	const normalized = optionId.toLowerCase();
	if (normalized.endsWith('+')) {
		const floor = Number(normalized.replace('+', '')) || 0;
		return value >= floor;
	}
	if (normalized.includes('-')) {
		const [minRaw, maxRaw] = normalized.split('-');
		const min = Number(minRaw) || 0;
		const max = Number(maxRaw) || 0;
		return value >= min && value <= max;
	}
	return Number(normalized) === value;
}

function timeOptionMatches(optionId: string, seconds: number): boolean {
	const normalized = optionId.toLowerCase();
	const minutes = seconds / 60;
	if (normalized.includes('under')) {
		const cap = Number(normalized.replace('under', '').replace('-', '')) || 0;
		return minutes < cap;
	}
	if (normalized.includes('over')) {
		const floor = Number(normalized.replace('over', '').replace('-', '')) || 0;
		return minutes >= floor;
	}
	if (normalized.includes('-')) {
		const [minRaw, maxRaw] = normalized.split('-');
		const min = Number(minRaw) || 0;
		const max = Number(maxRaw) || min;
		return minutes >= min && minutes <= max + 0.99;
	}
	return false;
}
