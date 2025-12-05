import { determineWinningTeamIndices } from '../../stats/compute-utils';
import { parseDuration, type LoadedGame } from '../../stats/types';

export interface EventPickemsLeader {
	label: string;
	value: number;
	percent: number;
}

const TOP_N = 5;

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
