import type { TournamentTeam } from '$lib/domain/riot-tournament';
import { coreRoles } from '$lib/utils/teams';

export function tournamentFixture() {
  const teams: TournamentTeam[] = [0, 1].map((t) => ({
    name: `Team ${t + 1}`,
    players: coreRoles.map((role, i) => ({
      role,
      puuid: `puuid-${t * 5 + i}`,
      riotId: `Player${t * 5 + i}#NA1`,
      gameName: `Player${t * 5 + i}`,
      tagLine: 'NA1',
    })),
  }));
  const game = {
    gameId: 1234,
    region: 'NA1',
    shortCode: 'NA-CODE',
    metaData: 'metadata',
    startTime: 1_800_000_000_000,
    winningTeam: teams[1].players.map(({ puuid }) => ({ puuid })),
    losingTeam: teams[0].players.map(({ puuid }) => ({ puuid })),
  };
  const raw = {
    metadata: { matchId: 'NA1_1234' },
    info: {
      gameId: 1234,
      platformId: 'NA1',
      tournamentCode: 'NA-CODE',
      gameType: 'CUSTOM_GAME',
      gameMode: 'CLASSIC',
      mapId: 11,
      gameStartTimestamp: game.startTime,
      gameDuration: 1859,
      gameVersion: '16.20.1',
      participants: teams.flatMap((team, t) =>
        team.players.map((p) => ({
          puuid: p.puuid,
          teamId: t === 0 ? 100 : 200,
          championId: 1,
          kills: 2,
          deaths: 4,
          assists: 6,
          firstBloodKill: false,
          totalDamageDealtToChampions: 12345,
          damageDealtToObjectives: 1234,
          damageDealtToTurrets: 500,
          totalDamageTaken: 6789,
          totalHeal: 1000,
          visionScore: 22,
          wardsPlaced: 8,
          wardsKilled: 2,
          visionWardsBoughtInGame: 1,
          goldEarned: t === 0 ? 16000 : 15000,
          totalMinionsKilled: 150,
          neutralMinionsKilled: 12,
          turretKills: 2,
          inhibitorKills: 0,
        })),
      ),
      teams: [100, 200].map((teamId) => ({
        teamId,
        win: teamId === 200,
        bans: [
          { championId: 2, pickTurn: 1 },
          { championId: -1, pickTurn: 2 },
        ],
        objectives: {
          tower: { kills: 8 },
          inhibitor: { kills: 2 },
          baron: { kills: 1 },
          dragon: { kills: 4 },
        },
      })),
    },
  };
  return {
    teams,
    game,
    raw,
    champions: { '1': 'Annie', '2': 'Olaf' },
    collectionId: 'customrs',
    code: 'NA-CODE',
  };
}
