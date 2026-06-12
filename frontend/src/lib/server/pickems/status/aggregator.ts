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

type PickemsTournamentOption = { tournamentId?: string | null; teams?: Array<any> | null };

export async function loadPickemsStatus(
	collectionId: string,
	scope?: StatsScopeFilter,
	options?: { tournament?: PickemsTournamentOption | null }
) {
	const normalizedTournamentId =
		typeof options?.tournament?.tournamentId === 'string' &&
		options.tournament.tournamentId.trim().length
			? options.tournament.tournamentId.trim()
			: (scope?.tournamentId ?? undefined);

	const normalizedScope: StatsScopeFilter | undefined =
		scope?.scope === 'tournament'
			? {
					...scope,
					tournamentId: normalizedTournamentId ?? scope.tournamentId,
					// Ignore stage filtering so all tournament games are considered for pickems status
					tournamentStageId: undefined
				}
			: !scope && normalizedTournamentId
				? { scope: 'tournament', tournamentId: normalizedTournamentId }
				: scope;

	const games = await loadGames(collectionId, normalizedScope);
	const teamCatalog = options?.tournament ? buildTeamCatalogFromTournament(options.tournament) : [];
	const playerCatalog = options?.tournament
		? buildPlayerCatalogFromTournament(options.tournament)
		: [];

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
