import type { TournamentTeam } from '$lib/domain/riot-tournament';
import type { UpsertGamePayload } from '$lib/server/mongo/games/repository';
import type { RiotTournamentGame } from './tournament-client';

export class RiotMatchValidationError extends Error {}
type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RiotMatchValidationError('Riot returned an incomplete match.');
  }
  return value as RecordValue;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value))
    throw new RiotMatchValidationError('Riot returned an incomplete match.');
  return value;
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RiotMatchValidationError(
      'Riot returned incomplete match statistics.',
    );
  }
  return value;
}
function optionalNumber(value: unknown): number | undefined {
  return value === undefined ? undefined : number(value);
}
function sameRoster(a: string[], b: string[]): boolean {
  return (
    a.length === b.length &&
    new Set(a).size === a.length &&
    a.every((id) => b.includes(id))
  );
}

export function verifyTournamentGame(
  games: RiotTournamentGame[],
  code: string,
  metadata: string,
  teams: TournamentTeam[],
): RiotTournamentGame | null {
  if (!Array.isArray(games))
    throw new RiotMatchValidationError('Invalid tournament result.');
  if (games.length === 0) return null;
  if (games.length !== 1)
    throw new RiotMatchValidationError(
      'This code was reused. Review the games manually.',
    );
  const game = games[0];
  if (
    game.shortCode !== code ||
    game.metaData !== metadata ||
    !['NA', 'NA1'].includes(game.region) ||
    !Number.isSafeInteger(game.gameId) ||
    game.gameId <= 0
  ) {
    throw new RiotMatchValidationError(
      'The Riot result does not match this tournament code.',
    );
  }
  const winners = Array.isArray(game.winningTeam)
    ? game.winningTeam.map((p) => p.puuid)
    : [];
  const losers = Array.isArray(game.losingTeam)
    ? game.losingTeam.map((p) => p.puuid)
    : [];
  if (
    winners.length !== 5 ||
    losers.length !== 5 ||
    !sameRoster(
      [...winners, ...losers],
      teams.flatMap((t) => t.players.map((p) => p.puuid)),
    )
  ) {
    throw new RiotMatchValidationError(
      'The completed game has a different roster. Use screenshot review.',
    );
  }
  return game;
}

export function importRiotMatch(options: {
  raw: unknown;
  game: RiotTournamentGame;
  collectionId: string;
  code: string;
  teams: TournamentTeam[];
  champions: Record<string, string>;
  now?: Date;
}): UpsertGamePayload {
  const { game, teams: draft, collectionId, code, champions } = options;
  const root = record(options.raw);
  const metadata = record(root.metadata);
  const info = record(root.info);
  const matchId = `NA1_${game.gameId}`;
  if (
    metadata.matchId !== matchId ||
    info.gameId !== game.gameId ||
    info.platformId !== 'NA1' ||
    info.mapId !== 11 ||
    info.gameMode !== 'CLASSIC' ||
    info.gameType !== 'CUSTOM_GAME' ||
    (info.tournamentCode !== undefined && info.tournamentCode !== code)
  ) {
    throw new RiotMatchValidationError(
      'The downloaded match does not match this NA tournament game.',
    );
  }
  const participants = array(info.participants).map(record);
  if (
    !sameRoster(
      participants.map((p) => String(p.puuid)),
      draft.flatMap((t) => t.players.map((p) => p.puuid)),
    )
  ) {
    throw new RiotMatchValidationError(
      'The downloaded match roster does not match the draft.',
    );
  }
  const riotTeams = array(info.teams).map(record);
  if (
    riotTeams.length !== 2 ||
    !riotTeams.some((t) => t.teamId === 100) ||
    !riotTeams.some((t) => t.teamId === 200) ||
    riotTeams.filter((t) => t.win === true).length !== 1 ||
    riotTeams.filter((t) => t.win === false).length !== 1
  ) {
    throw new RiotMatchValidationError(
      'Riot has not supplied a final match result.',
    );
  }
  const seconds = number(info.gameDuration);
  const startedAt = number(info.gameStartTimestamp);
  if (
    seconds <= 0 ||
    startedAt <= 0 ||
    !Number.isFinite(new Date(startedAt).getTime())
  ) {
    throw new RiotMatchValidationError(
      'Riot has not supplied the match timing.',
    );
  }
  const championName = (id: unknown): string => {
    const name = champions[String(id)];
    if (!name)
      throw new RiotMatchValidationError(
        'Champion data needs refreshing before this match can be imported.',
      );
    return name;
  };
  const mapped = [100, 200].map((teamId) => {
    const riotTeam = riotTeams.find((t) => t.teamId === teamId)!;
    const members = participants.filter((p) => p.teamId === teamId);
    const draftedTeam = draft.find((t) =>
      sameRoster(
        t.players.map((p) => p.puuid),
        members.map((p) => String(p.puuid)),
      ),
    );
    if (!draftedTeam)
      throw new RiotMatchValidationError(
        'Players changed teams in the lobby. Use screenshot review.',
      );
    const isWinner = riotTeam.win === true;
    if (
      isWinner &&
      !sameRoster(
        members.map((p) => String(p.puuid)),
        game.winningTeam.map((p) => p.puuid),
      )
    ) {
      throw new RiotMatchValidationError('Riot returned conflicting winners.');
    }
    const side = teamId === 100 ? 'Blue Side' : 'Red Side';
    const objectives = record(riotTeam.objectives);
    const objective = (key: string) => number(record(objectives[key]).kills);
    const sum = (key: string) =>
      members.reduce((total, p) => total + number(p[key]), 0);
    const players = members.map((p) => {
      const identity = draftedTeam.players.find(
        (entry) => entry.puuid === p.puuid,
      )!;
      // Use the latest authenticated Riot ID when Match-V5 includes it, otherwise the verified draft snapshot.
      const gameName =
        typeof p.riotIdGameName === 'string' && p.riotIdGameName
          ? p.riotIdGameName
          : identity.gameName;
      const tagLine =
        typeof p.riotIdTagline === 'string' && p.riotIdTagline
          ? p.riotIdTagline
          : identity.tagLine;
      const riotId = `${gameName}#${tagLine}`;
      return {
        team: side,
        summoner: riotId,
        nameReviewStatus: 'reviewed',
        champion: championName(p.championId),
        role: identity.role,
        identity: {
          puuid: identity.puuid,
          riotId,
          gameName,
          tagLine,
          platformId: 'NA1',
        },
        combat: {
          kda: `${number(p.kills)}/${number(p.deaths)}/${number(p.assists)}`,
          first_blood: p.firstBloodKill === true,
        },
        damage_dealt: {
          total_to_champions: number(p.totalDamageDealtToChampions),
          total_damage_to_objectives: optionalNumber(p.damageDealtToObjectives),
          total_damage_to_turrets: optionalNumber(p.damageDealtToTurrets),
        },
        damage_taken_and_healed: {
          damage_taken: optionalNumber(p.totalDamageTaken),
          damage_healed: optionalNumber(p.totalHeal),
        },
        vision: {
          vision_score: number(p.visionScore),
          wards_placed: number(p.wardsPlaced),
          wards_destroyed: optionalNumber(p.wardsKilled),
          control_wards_purchased: optionalNumber(p.visionWardsBoughtInGame),
        },
        income_and_minions: {
          gold_earned: number(p.goldEarned),
          minions_killed: number(p.totalMinionsKilled),
          neutral_minions_killed: number(p.neutralMinionsKilled),
        },
        misc: {
          towers_destroyed: optionalNumber(p.turretKills),
          inhibitors_destroyed: optionalNumber(p.inhibitorKills),
          first_blood: p.firstBloodKill === true,
        },
      };
    });
    return {
      name: side,
      displayName: draftedTeam.name,
      side: teamId === 100 ? 'blue' : 'red',
      kills_deaths_assists: [sum('kills'), sum('deaths'), sum('assists')],
      team_gold_earned_display: sum('goldEarned'),
      objectives_from_scoreboard_order: [
        objective('tower'),
        objective('inhibitor'),
        objective('baron'),
        objective('dragon'),
      ],
      bans: array(riotTeam.bans)
        .map(record)
        .sort((a, b) => Number(a.pickTurn) - Number(b.pickTurn))
        .map((ban) =>
          Number(ban.championId) <= 0 ? null : championName(ban.championId),
        ),
      players,
    };
  });
  return {
    slug: `riot-${matchId.toLowerCase()}`,
    collectionId,
    scope: 'pickup',
    meta: {
      result:
        riotTeams.find((t) => t.win === true)!.teamId === 100
          ? 'Blue Side'
          : 'Red Side',
      date: new Date(startedAt).toISOString(),
      game_id: matchId,
      game_time: `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`,
      map: "Summoner's Rift",
      queue: 'Tournament Custom',
      game_version: info.gameVersion,
    },
    teams: mapped,
    sources: [
      {
        type: 'riot-tournament',
        reference: matchId,
        importedAt: (options.now ?? new Date()).toISOString(),
      },
    ],
    // Keep the authoritative response for future fields without another Riot request.
    riotMatch: options.raw,
  };
}
