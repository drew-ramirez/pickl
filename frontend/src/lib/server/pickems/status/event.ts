import { determineWinningTeamIndices } from '../../stats/compute-utils';
import { parseDuration, type LoadedGame } from '../../stats/types';

export interface EventPickemsLeader {
  label: string;
  value: number;
  percent?: number;
  subtitle?: string;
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

  for (const game of games) {
    game.teams.forEach((team) => {
      const players = Array.isArray(team.players) ? team.players : [];
      for (const player of players) {
        if (
          typeof (player as any)?.combat?.largest_multi_kill === 'number' &&
          (player as any).combat.largest_multi_kill >= 5
        ) {
          totalPentakills += 1;
        }
      }
    });
  }

  return {
    pentakills: [
      {
        label: 'Total Pentakills',
        value: totalPentakills,
        percent: undefined,
        subtitle: `Games: ${games.length}`,
      },
    ],
  };
}

export function buildEventSideWinsLeaderboard(games: LoadedGame[]) {
  const sideWins: Record<'blue' | 'red', number> = { blue: 0, red: 0 };

  for (const game of games) {
    const winningTeams = determineWinningTeamIndices(
      game.teams.map((team) => team.team_gold_earned_display ?? 0),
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
      percent: undefined,
      subtitle: `Games: ${totalWins}`,
    },
    {
      label: 'Red Side',
      value: sideWins.red,
      percent: undefined,
      subtitle: `Games: ${totalWins}`,
    },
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
      percent: undefined,
      subtitle: `Avg/game: ${games.length ? (sideDragons.blue / games.length).toFixed(1) : '0.0'}`,
    },
    {
      label: 'Red Side',
      value: sideDragons.red,
      percent: undefined,
      subtitle: `Avg/game: ${games.length ? (sideDragons.red / games.length).toFixed(1) : '0.0'}`,
    },
  ].sort((a, b) => b.value - a.value);

  return { sideDragons: leaders };
}

const LONGEST_GAME_BUCKETS = [
  { min: 0, max: 29 * 60 + 59, label: 'Under 30:00' },
  { min: 30 * 60, max: 34 * 60 + 59, label: '30:00 - 34:59' },
  { min: 35 * 60, max: 39 * 60 + 59, label: '35:00 - 39:59' },
  { min: 40 * 60, max: 44 * 60 + 59, label: '40:00 - 44:59' },
  { min: 45 * 60, max: Number.POSITIVE_INFINITY, label: 'Over 45:00' },
];

function getBucketForDuration(seconds: number): string {
  for (const bucket of LONGEST_GAME_BUCKETS) {
    if (seconds >= bucket.min && seconds <= bucket.max) return bucket.label;
  }
  return 'Unknown';
}

function teamName(team: any, idx: number): string {
  if (typeof team?.displayName === 'string' && team.displayName.trim().length)
    return team.displayName.trim();
  if (typeof team?.shortName === 'string' && team.shortName.trim().length)
    return team.shortName.trim();
  if (typeof team?.name === 'string' && team.name.trim().length)
    return team.name.trim();
  return `Team ${idx + 1}`;
}

function matchupLabel(game: LoadedGame): string {
  const team1 = teamName(game.teams[0], 0);
  const team2 = teamName(game.teams[1], 1);
  return `${team1} vs ${team2}`;
}

function durationToLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

export function buildEventLongestGameLeaderboard(games: LoadedGame[]) {
  const entries = games
    .map((game, idx) => {
      const duration =
        Number(game.durationSeconds) && Number.isFinite(game.durationSeconds)
          ? game.durationSeconds
          : parseDuration(game.meta?.game_time ?? null) || 0;

      return {
        gameId: game.meta?.game_id ?? `game-${idx + 1}`,
        duration,
        bucket: getBucketForDuration(duration),
        matchup: matchupLabel(game),
      };
    })
    .filter((entry) => Number.isFinite(entry.duration) && entry.duration > 0)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 5)
    .map((entry) => ({
      label: `${entry.bucket}`,
      value: durationToLabel(entry.duration),
      subtitle: entry.matchup,
    }));

  return { longestGame: entries };
}

export function buildEventTowersLeaderboard(games: LoadedGame[]) {
  let totalTowers = 0;

  for (const game of games) {
    const towersThisGame = game.teams.reduce((sum, team) => {
      const towers = Array.isArray(team.objectives_from_scoreboard_order)
        ? Number(team.objectives_from_scoreboard_order[0]) || 0
        : typeof (team as any)?.misc?.towers_destroyed === 'number'
          ? Number((team as any)?.misc?.towers_destroyed)
          : 0;
      return sum + towers;
    }, 0);
    totalTowers += towersThisGame;
  }

  return {
    towers: [
      {
        label: 'Total Towers',
        value: totalTowers,
        percent: undefined,
        subtitle: `Avg/game: ${games.length ? (totalTowers / games.length).toFixed(1) : '0.0'}`,
      },
    ],
  };
}
