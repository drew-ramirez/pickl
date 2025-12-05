import { loadGames } from '../../stats/loaders';
import type { StatsScopeFilter } from '../../stats/types';
import {
	buildPlayerCatalogFromTournament,
	buildTeamCatalogFromTournament
} from '$lib/utils/pickems';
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

export async function loadPickemsStatus(
	collectionId: string,
	scope?: StatsScopeFilter,
	options?: { tournament?: { teams?: Array<any> | null } | null }
) {
	const games = await loadGames(collectionId, scope);
	const teamCatalog = options?.tournament ? buildTeamCatalogFromTournament(options.tournament) : [];
	const playerCatalog = options?.tournament ? buildPlayerCatalogFromTournament(options.tournament) : [];

	return {
		champions: buildChampionPickemsLeaderboards(games),
		players: buildPlayerPickemsLeaderboards(games, playerCatalog),
		teams: {
			...buildTeamUniqueChampsLeaderboard(games, teamCatalog),
			...buildTeamLongestGameLeaderboard(games, teamCatalog),
			...buildTeamShortestGameLeaderboard(games, teamCatalog),
			...buildTeamMostKillsLeaderboard(games, teamCatalog),
			...buildTeamObjectivesLeaderboard(games, teamCatalog),
			...buildTeamTowersLeaderboard(games, teamCatalog)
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
