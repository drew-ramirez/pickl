import { loadGames } from '../../stats/loaders';
import type { StatsScopeFilter } from '../../stats/types';
import { buildChampionPickemsLeaderboards } from './champions';
import { buildPlayerPickemsLeaderboards } from './players';
import {
	buildTeamLongestGameLeaderboard,
	buildTeamMostKillsLeaderboard,
	buildTeamObjectivesLeaderboard,
	buildTeamShortestGameLeaderboard,
	buildTeamTowersLeaderboard,
	buildTeamUniqueChampsLeaderboard
} from './teams';
import {
	buildEventPentakillsLeaderboard,
	buildEventSideDragonsLeaderboard,
	buildEventSideWinsLeaderboard,
	buildEventLongestGameLeaderboard,
	buildEventTowersLeaderboard
} from './event';

export async function loadPickemsStatus(collectionId: string, scope?: StatsScopeFilter) {
	const games = await loadGames(collectionId, scope);

	return {
		champions: buildChampionPickemsLeaderboards(games),
		players: buildPlayerPickemsLeaderboards(games),
		teams: {
			...buildTeamUniqueChampsLeaderboard(games),
			...buildTeamLongestGameLeaderboard(games),
			...buildTeamShortestGameLeaderboard(games),
			...buildTeamMostKillsLeaderboard(games),
			...buildTeamObjectivesLeaderboard(games),
			...buildTeamTowersLeaderboard(games)
		},
		event: {
			...buildEventPentakillsLeaderboard(games),
			...buildEventSideWinsLeaderboard(games),
			...buildEventSideDragonsLeaderboard(games),
			...buildEventLongestGameLeaderboard(games),
			...buildEventTowersLeaderboard(games)
		}
	};
}
