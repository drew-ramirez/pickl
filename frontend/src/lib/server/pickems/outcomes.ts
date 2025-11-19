import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
import type {
	AggregatedTournamentStats,
	PlayerStats,
	TeamStats,
	ValueSample
} from './aggregation';
import { normalizeKey } from './aggregation';

export type QuestionOutcome = {
	rankings: string[];
	rankingKeys: string[];
	optionId?: string | null;
	value?: number | string | null;
	detail?: string | null;
};

type RankingEntry = { label: string; key?: string };

export function computeQuestionOutcomes(
	questions: Map<string, CrystalBallQuestionTemplate>,
	stats: AggregatedTournamentStats
): Map<string, QuestionOutcome> {
	const outcomes = new Map<string, QuestionOutcome>();

	const championList = Array.from(stats.champions.entries());
	const playerList = Array.from(stats.players.entries());
	const teamList = Array.from(stats.teams.entries());

	const championMostPickedPairs = championList
		.filter(([, data]) => data.picks > 0)
		.sort((a, b) => {
			if (b[1].picks !== a[1].picks) return b[1].picks - a[1].picks;
			return a[0].localeCompare(b[0]);
		});
	const championMostPickedOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostPickedPairs),
		{ value: championMostPickedPairs[0]?.[1].picks ?? null }
	);
	if (championMostPickedOutcome) {
		outcomes.set('champion-most-picked', championMostPickedOutcome);
	}

	const championMostBannedPairs = championList
		.filter(([, data]) => data.bans > 0)
		.sort((a, b) => {
			if (b[1].bans !== a[1].bans) return b[1].bans - a[1].bans;
			return a[0].localeCompare(b[0]);
		});
	const championMostBannedOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostBannedPairs),
		{ value: championMostBannedPairs[0]?.[1].bans ?? null }
	);
	if (championMostBannedOutcome) {
		outcomes.set('champion-most-banned', championMostBannedOutcome);
	}

	const championHighestWinRatePairs = championList
		.filter(([, data]) => data.picks >= 5)
		.sort((a, b) => {
			const winRateA = a[1].picks > 0 ? a[1].wins / a[1].picks : 0;
			const winRateB = b[1].picks > 0 ? b[1].wins / b[1].picks : 0;
			if (winRateB !== winRateA) return winRateB - winRateA;
			return b[1].picks - a[1].picks;
		});
	const championHighestWinRateOutcome = createOutcome(
		buildRankingEntriesFromPairs(championHighestWinRatePairs),
		{
			value:
				championHighestWinRatePairs[0]?.[1].picks > 0
					? championHighestWinRatePairs[0][1].wins / championHighestWinRatePairs[0][1].picks
					: null
		}
	);
	if (championHighestWinRateOutcome) {
		outcomes.set('champion-highest-winrate', championHighestWinRateOutcome);
	}

	const championLowestWinRatePairs = championList
		.filter(([, data]) => data.picks >= 5)
		.sort((a, b) => {
			const winRateA = a[1].picks > 0 ? a[1].wins / a[1].picks : 0;
			const winRateB = b[1].picks > 0 ? b[1].wins / b[1].picks : 0;
			if (winRateA !== winRateB) return winRateA - winRateB;
			return b[1].picks - a[1].picks;
		});
	const championLowestWinRateOutcome = createOutcome(
		buildRankingEntriesFromPairs(championLowestWinRatePairs),
		{
			value:
				championLowestWinRatePairs[0]?.[1].picks > 0
					? championLowestWinRatePairs[0][1].wins / championLowestWinRatePairs[0][1].picks
					: null
		}
	);
	if (championLowestWinRateOutcome) {
		outcomes.set('champion-lowest-winrate', championLowestWinRateOutcome);
	}

	const championMostKillsPairs = championList
		.filter(([, data]) => data.kills > 0)
		.sort((a, b) => {
			if (b[1].kills !== a[1].kills) return b[1].kills - a[1].kills;
			return a[0].localeCompare(b[0]);
		});
	const championMostKillsOutcome = createOutcome(
		buildRankingEntriesFromPairs(championMostKillsPairs),
		{ value: championMostKillsPairs[0]?.[1].kills ?? null }
	);
	if (championMostKillsOutcome) {
		outcomes.set('champion-most-kills', championMostKillsOutcome);
	}

	const playerHighestKdaPairs = playerList
		.filter(([, data]) => data.games > 0)
		.sort((a, b) => {
			const ratioA = (a[1].kills + a[1].assists) / Math.max(1, a[1].deaths);
			const ratioB = (b[1].kills + b[1].assists) / Math.max(1, b[1].deaths);
			if (ratioB !== ratioA) return ratioB - ratioA;
			return b[1].kills - a[1].kills;
		});
	const playerHighestKdaOutcome = createOutcome(buildRankingEntriesFromPairs(playerHighestKdaPairs), {
		value:
			playerHighestKdaPairs[0]
				? (playerHighestKdaPairs[0][1].kills + playerHighestKdaPairs[0][1].assists) /
					Math.max(1, playerHighestKdaPairs[0][1].deaths)
				: null
	});
	if (playerHighestKdaOutcome) {
		outcomes.set('player-highest-kda', playerHighestKdaOutcome);
	}

	const playerMostUniquePairs = playerList
		.filter(([, data]) => data.champions.size > 0)
		.sort((a, b) => {
			if (b[1].champions.size !== a[1].champions.size) {
				return b[1].champions.size - a[1].champions.size;
			}
			return a[0].localeCompare(b[0]);
		});
	const playerMostUniqueOutcome = createOutcome(
		buildRankingEntriesFromPairs(playerMostUniquePairs),
		{ value: playerMostUniquePairs[0]?.[1].champions.size ?? null }
	);
	if (playerMostUniqueOutcome) {
		outcomes.set('player-most-different-champions', playerMostUniqueOutcome);
	}

	const pentakillOutcome = createOutcome(
		stats.event.pentakillEvents
			.slice()
			.sort((a, b) => a.timestamp - b.timestamp)
			.map((entry) => ({ label: entry.player, key: entry.player }))
	);
	if (pentakillOutcome) {
		outcomes.set('player-first-pentakill', pentakillOutcome);
	}

	const playerMostFirstBloodsPairs = playerList
		.filter(([, data]) => data.firstBloods > 0)
		.sort((a, b) => {
			if (b[1].firstBloods !== a[1].firstBloods) {
				return b[1].firstBloods - a[1].firstBloods;
			}
			return a[0].localeCompare(b[0]);
		});
	const playerMostFirstBloodsOutcome = createOutcome(
		buildRankingEntriesFromPairs(playerMostFirstBloodsPairs),
		{ value: playerMostFirstBloodsPairs[0]?.[1].firstBloods ?? null }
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

	const teamMostUniquePairs = teamList
		.filter(([, data]) => data.champions.size > 0)
		.sort((a, b) => {
			if (b[1].champions.size !== a[1].champions.size) {
				return b[1].champions.size - a[1].champions.size;
			}
			return a[0].localeCompare(b[0]);
		});
	const teamMostUniqueOutcome = createOutcome(
		buildRankingEntriesFromPairs(teamMostUniquePairs),
		{ value: teamMostUniquePairs[0]?.[1].champions.size ?? null }
	);
	if (teamMostUniqueOutcome) {
		outcomes.set('team-most-unique-champions', teamMostUniqueOutcome);
	}

	addTeamDurationOutcome(outcomes, 'team-longest-game', teamList, (stats) => stats.longestGame, false);
	addTeamDurationOutcome(outcomes, 'team-shortest-game', teamList, (stats) => stats.shortestGame, true);

	const teamMostKillsPairs = teamList
		.filter(([, data]) => data.kills > 0)
		.sort((a, b) => {
			if (b[1].kills !== a[1].kills) return b[1].kills - a[1].kills;
			return a[0].localeCompare(b[0]);
		});
	const teamMostKillsOutcome = createOutcome(
		buildRankingEntriesFromPairs(teamMostKillsPairs),
		{ value: teamMostKillsPairs[0]?.[1].kills ?? null }
	);
	if (teamMostKillsOutcome) {
		outcomes.set('team-most-kills', teamMostKillsOutcome);
	}

	const teamMostObjectivesPairs = teamList
		.filter(([, data]) => data.dragons + data.barons > 0)
		.sort((a, b) => {
			const diff = b[1].dragons + b[1].barons - (a[1].dragons + a[1].barons);
			if (diff !== 0) return diff;
			return a[0].localeCompare(b[0]);
		});
	const teamMostObjectivesOutcome = createOutcome(
		buildRankingEntriesFromPairs(teamMostObjectivesPairs),
		{
			value: teamMostObjectivesPairs[0]
				? teamMostObjectivesPairs[0][1].dragons + teamMostObjectivesPairs[0][1].barons
				: null
		}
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
	const rankingEntries = buildRankingEntriesFromPairs(sorted);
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
	const rankingEntries = buildRankingEntriesFromPairs(sorted);
	if (rankingEntries.length) {
		const outcome = createOutcome(rankingEntries, { value: selector(sorted[0][1]).value });
		if (outcome) outcomes.set(questionId, outcome);
	}
}

function buildRankingEntriesFromPairs(pairs: Array<[string, any]>, limit = 5): RankingEntry[] {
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
