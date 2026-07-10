import {
  formatDuration,
  type LoadedGame,
  type MatchTimelineEntry,
} from '../types';

export function buildTimelineProjection(
  games: LoadedGame[],
): MatchTimelineEntry[] {
  return games.map((game) => {
    const sortedTeams = [...game.teams].sort(
      (a, b) =>
        (b.team_gold_earned_display ?? 0) - (a.team_gold_earned_display ?? 0),
    );
    const winner = sortedTeams[0];
    const loser = sortedTeams[1];
    return {
      code: `#${game.id.toUpperCase()}`,
      games:
        winner && loser
          ? `${winner.name ?? 'Team A'} ${winner.kills_deaths_assists?.[0] ?? 0} - ${
              loser.kills_deaths_assists?.[0] ?? 0
            } ${loser.name ?? 'Team B'}`
          : `${winner?.name ?? 'Team'} victory`,
      result: winner?.name ?? 'Victory',
      keyMoment: null,
      date: game.meta.date ?? '--',
      duration: game.meta.game_time ?? formatDuration(game.durationSeconds),
    };
  });
}
