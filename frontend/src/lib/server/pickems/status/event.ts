import { determineWinningTeamIndices } from '../../stats/compute-utils';
import { parseDuration, type LoadedGame } from '../../stats/types';

export interface EventPickemsLeader {
	label: string;
	value: number;
	percent: number;
}

const TOP_N = 5;

function detectSide(team: any): 'blue' | 'red' | null {
	const raw =
		(typeof team?.displayName === 'string' && team.displayName) ||
		(typeof team?.shortName === 'string' && team.shortName) ||
		(typeof team?.name === 'string' && team.name) ||
		'';
	const normalized = raw.toLowerCase().trim();
	if (normalized.includes('blue side') || normalized === 'blue') return 'blue';
	if (normalized.includes('red side') || normalized === 'red') return 'red';
	return null;
}

export function buildEventPentakillsLeaderboard(games: LoadedGame[]) {
	let totalPentakills = 0;

	const teams = games.map((game, gameIndex) => {
		const winningTeams = determineWinningTeamIndices(
			game.teams.map((team) => team.team_gold_earned_display ?? 0)
		);

		let pentasThisGame = 0;

		game.teams.forEach((team, teamIndex) => {
			const players = Array.isArray(team.players) ? team.players : [];
			for (const player of players) {
				if (
					typeof (player as any)?.combat?.largest_multi_kill === 'number' &&
					(player as any).combat.largest_multi_kill >= 5
				) {
					pentasThisGame += 1;
				}
			}
		});

		totalPentakills += pentasThisGame;

		return {
			label: game.meta?.game_id ?? `game-${gameIndex + 1}`,
			value: pentasThisGame
		};
	});

	const leaders = teams
		.sort((a, b) => b.value - a.value)
		.slice(0, TOP_N)
		.map((entry) => ({
			label: entry.label,
			value: entry.value,
			percent: totalPentakills > 0 ? entry.value / totalPentakills : 0
		}));

	return { pentakills: leaders };
}

export function buildEventSideWinsLeaderboard(games: LoadedGame[]) {
	const sideWins: Record<'blue' | 'red', number> = { blue: 0, red: 0 };

	for (const game of games) {
		const winningTeams = determineWinningTeamIndices(
			game.teams.map((team) => team.team_gold_earned_display ?? 0)
		);

		game.teams.forEach((team, teamIndex) => {
			const side = detectSide(team);
			if (!side) return;
			if (winningTeams.has(teamIndex)) {
				sideWins[side] += 1;
			}
		});
	}

	const totalWins = sideWins.blue + sideWins.red;
	const leaders: EventPickemsLeader[] = [
		{
			label: 'Blue Side',
			value: sideWins.blue,
			percent: totalWins > 0 ? sideWins.blue / totalWins : 0
		},
		{
			label: 'Red Side',
			value: sideWins.red,
			percent: totalWins > 0 ? sideWins.red / totalWins : 0
		}
	].sort((a, b) => b.value - a.value);

	return { sideWins: leaders };
}

export function buildEventSideDragonsLeaderboard(games: LoadedGame[]) {
	const sideDragons: Record<'blue' | 'red', number> = { blue: 0, red: 0 };

	for (const game of games) {
		game.teams.forEach((team) => {
			const side = detectSide(team);
			if (!side) return;

			const dragons = Array.isArray(team.objectives_from_scoreboard_order)
				? Number(team.objectives_from_scoreboard_order[3]) || 0
				: 0;
			sideDragons[side] += dragons;
		});
	}

	const total = sideDragons.blue + sideDragons.red;
	const leaders: EventPickemsLeader[] = [
		{
			label: 'Blue Side',
			value: sideDragons.blue,
			percent: total > 0 ? sideDragons.blue / total : 0
		},
		{
			label: 'Red Side',
			value: sideDragons.red,
			percent: total > 0 ? sideDragons.red / total : 0
		}
	].sort((a, b) => b.value - a.value);

	return { sideDragons: leaders };
}

export function buildEventLongestGameLeaderboard(games: LoadedGame[]) {
	const leaders = games
		.map((game, idx) => {
			const duration = parseDuration(game.meta?.game_time ?? null) || game.durationSeconds || 0;
			return {
				label: game.meta?.game_id ?? `game-${idx + 1}`,
				value: duration
			};
		})
		.sort((a, b) => b.value - a.value)
		.slice(0, 1)
		.map((entry) => ({
			label: entry.label,
			value: entry.value,
			percent: 0
		}));

	return { longestGame: leaders };
}

export function buildEventTowersLeaderboard(games: LoadedGame[]) {
	let totalTowers = 0;

	const entries = games.map((game, idx) => {
		const towersThisGame = game.teams.reduce((sum, team) => {
			const towers = Array.isArray(team.objectives_from_scoreboard_order)
				? Number(team.objectives_from_scoreboard_order[0]) || 0
				: typeof (team as any)?.misc?.towers_destroyed === 'number'
					? Number((team as any)?.misc?.towers_destroyed)
					: 0;
			return sum + towers;
		}, 0);
		totalTowers += towersThisGame;
		return {
			label: game.meta?.game_id ?? `game-${idx + 1}`,
			value: towersThisGame
		};
	});

	const leaders = entries
		.sort((a, b) => b.value - a.value)
		.slice(0, 1)
		.map((entry) => ({
			label: entry.label,
			value: entry.value,
			percent: totalTowers > 0 ? entry.value / totalTowers : 0
		}));

	return { towers: leaders };
}
