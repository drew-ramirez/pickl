import { getProfileIconUrl } from '$lib/utils/riot-assets';
import { parseKda, type LoadedGame } from '../../stats/types';

export interface PlayerPickemsLeader {
	playerId: string;
	label: string;
	icon: string | null;
	value: number;
	percent: number;
	games: number;
	kda: number;
	uniqueChamps: number;
}

type PlayerAccumulator = {
	games: number;
	kills: number;
	deaths: number;
	assists: number;
};

const MIN_GAMES_FOR_KDA = 3;
const TOP_N = 5;

function createPlayer(id: string): PlayerAccumulator {
	return {
		games: 0,
		kills: 0,
		deaths: 0,
		assists: 0
	};
}

function labelForPlayer(id: string): { label: string; icon: string | null } {
	return {
		label: id,
		icon: getProfileIconUrl(Number.NaN)
	};
}

function normalizePlayerId(player: any, fallbackIndex: number): string {
	if (typeof player?.riotId === 'string' && player.riotId.trim().length) return player.riotId.trim();
	if (typeof player?.summoner === 'string' && player.summoner.trim().length) return player.summoner.trim();
	if (typeof player?.twitchUsername === 'string' && player.twitchUsername.trim().length)
		return player.twitchUsername.trim();
	return `player-${fallbackIndex + 1}`;
}

export function buildPlayerPickemsLeaderboards(games: LoadedGame[]) {
	const players = new Map<string, PlayerAccumulator>();

	for (const game of games) {
		game.teams.forEach((team) => {
			const roster = Array.isArray(team.players) ? team.players : [];
			roster.forEach((player, playerIndex) => {
				const playerId = normalizePlayerId(player, playerIndex);
				const acc = players.get(playerId) ?? createPlayer(playerId);
				acc.games += 1;

				const { kills, deaths, assists } = parseKda(player?.combat?.kda);
				acc.kills += kills;
				acc.deaths += deaths;
				acc.assists += assists;

				players.set(playerId, acc);
			});
		});
	}

	const entries = Array.from(players.entries());

	const highestKda = entries
		.filter(([, acc]) => acc.games >= MIN_GAMES_FOR_KDA)
		.sort((a, b) => {
			const kdaA = (a[1].kills + a[1].assists) / Math.max(1, a[1].deaths);
			const kdaB = (b[1].kills + b[1].assists) / Math.max(1, b[1].deaths);
			return kdaB - kdaA;
		})
		.slice(0, TOP_N)
		.map(([playerId, acc]) => {
			const { label, icon } = labelForPlayer(playerId);
			const value = (acc.kills + acc.assists) / Math.max(1, acc.deaths);
			return {
				playerId,
				label,
				icon,
				value,
				percent: 0,
				games: acc.games,
				kda: value,
				uniqueChamps: 0
			};
		});

	return {
		highestKda
	};
}
