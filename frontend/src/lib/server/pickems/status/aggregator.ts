import { loadGames } from '../../stats/loaders';
import type { StatsScopeFilter } from '../../stats/types';
import {
	buildPlayerCatalogFromTournament,
	buildTeamCatalogFromTournament
} from '$lib/utils/pickems';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';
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
const PICKEMS_STATUS_REDIS_TTL_SECONDS = 10 * 60;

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

	const normalizedCollection = collectionId?.trim().toLowerCase() || 'default';
	const cacheKey = redisKey(
		'pickems',
		'status',
		normalizedCollection,
		normalizedScope?.scope ?? 'all',
		normalizedScope?.tournamentId ?? options?.tournament?.tournamentId ?? 'all',
		normalizedScope?.tournamentStageId ?? 'all'
	);

	if (redisAvailable) {
		const cached = await redisGet<any>(cacheKey).catch(() => null);
		if (cached) {
			logCache('hit', cacheKey);
			return cached;
		}
		logCache('miss', cacheKey);
	}

	const games = await loadGames(collectionId, normalizedScope);
	const teamCatalog = options?.tournament ? buildTeamCatalogFromTournament(options.tournament) : [];
	const playerCatalog = options?.tournament
		? buildPlayerCatalogFromTournament(options.tournament)
		: [];

	const status = {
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

	if (redisAvailable) {
		void redisSet(cacheKey, status, { ttlSeconds: PICKEMS_STATUS_REDIS_TTL_SECONDS }).catch(
			(err) => {
				console.warn('[pickems-status] Failed to set redis cache', err);
			}
		);
		logCache('set', cacheKey, { ttlSeconds: PICKEMS_STATUS_REDIS_TTL_SECONDS });
	}

	return status;
}
