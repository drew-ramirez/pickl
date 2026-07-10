import { getProfileIconUrl } from '$lib/utils/riot-assets';
import { parseDuration, type LoadedGame } from '../../stats/types';

export interface TeamPickemsLeader {
  teamId: string;
  label: string;
  icon: string | null;
  value: number;
  percent?: number;
  subtitle?: string;
  games: number;
}

type TeamAccumulator = {
  games: number;
  uniqueChamps: Set<string>;
  longestGameSeconds: number;
  shortestGameSeconds: number | null;
  kills: number;
  objectives: number;
  towers: number;
};

type TeamCatalog = Array<{
  id: string;
  name: string;
  logo: string;
  players: string[];
}>;

const TOP_N = 5;

function resolveDurationSeconds(game: LoadedGame): number {
  const parsed = parseDuration(game.meta?.game_time ?? null);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;

  if (Number.isFinite(game.durationSeconds) && game.durationSeconds > 0)
    return game.durationSeconds;

  const numeric = Number(game.meta?.game_time);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function createTeam(id: string): TeamAccumulator {
  return {
    games: 0,
    uniqueChamps: new Set<string>(),
    longestGameSeconds: 0,
    shortestGameSeconds: null,
    kills: 0,
    objectives: 0,
    towers: 0,
  };
}

function teamLabel(
  team: any,
  fallbackId: string,
  catalog?: TeamCatalog,
): { label: string; icon: string | null } {
  const normalizeLabel = (value: string) => value.toLowerCase().trim();
  const normalizedId = normalizeTeamId(team, 0);
  const match = catalog?.find(
    (entry) =>
      entry.id === normalizedId ||
      (entry.name &&
        normalizeLabel(entry.name) === normalizeLabel(normalizedId)),
  );

  if (!match && catalog?.length && Array.isArray(team?.players)) {
    const teamPlayerIds = new Set<string>();

    const pushId = (value: string | null | undefined) => {
      if (!value || typeof value !== 'string') return;
      const normalized = value.trim().toLowerCase();
      if (!normalized) return;
      teamPlayerIds.add(normalized);
      const [tagless] = normalized.split('#');
      if (tagless) teamPlayerIds.add(tagless);
    };

    (team.players as any[]).forEach((player) => {
      if (!player || typeof player !== 'object') return;
      pushId((player as any)?.summoner);
      pushId((player as any)?.summonerName);
      pushId((player as any)?.riotId);
      pushId((player as any)?.gameName);
    });

    const rosterMatch = catalog.find((entry) =>
      entry.players.some((p) => teamPlayerIds.has(p)),
    );
    if (rosterMatch) {
      return {
        label: rosterMatch.name,
        icon: rosterMatch.logo,
      };
    }
  }

  if (match) {
    return {
      label: match.name,
      icon: match.logo,
    };
  }

  const name =
    typeof team?.displayName === 'string' && team.displayName.trim().length
      ? team.displayName.trim()
      : typeof team?.shortName === 'string' && team.shortName.trim().length
        ? team.shortName.trim()
        : typeof team?.name === 'string' && team.name.trim().length
          ? team.name.trim()
          : fallbackId;
  return {
    label: name,
    icon: getProfileIconUrl(Number.NaN),
  };
}

function normalizeTeamId(team: any, fallbackIndex: number): string {
  if (typeof team?.id === 'string' && team.id.trim().length)
    return team.id.trim();
  const displayLabel =
    (typeof team?.displayName === 'string' &&
      team.displayName.trim().length &&
      team.displayName.trim()) ||
    (typeof team?.shortName === 'string' &&
      team.shortName.trim().length &&
      team.shortName.trim()) ||
    null;
  if (displayLabel) return displayLabel;
  const name =
    typeof team?.name === 'string' && team.name.trim().length
      ? team.name.trim()
      : `team-${fallbackIndex + 1}`;
  return name;
}

export function buildTeamUniqueChampsLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;
      acc.longestGameSeconds = Math.max(
        acc.longestGameSeconds,
        parseDuration(game.meta?.game_time ?? null) ||
          game.durationSeconds ||
          0,
      );
      const duration =
        parseDuration(game.meta?.game_time ?? null) ||
        game.durationSeconds ||
        0;
      acc.shortestGameSeconds =
        acc.shortestGameSeconds === null
          ? duration
          : Math.min(acc.shortestGameSeconds, duration);

      const players = Array.isArray(team.players) ? team.players : [];
      for (const player of players) {
        const champ =
          typeof player?.champion === 'string' ? player.champion.trim() : '';
        if (champ) acc.uniqueChamps.add(champ);
      }

      const [teamKills] = team.kills_deaths_assists ?? [0, 0, 0];
      acc.kills += Number(teamKills) || 0;

      // objectives: barons (index 2) + dragons (index 3)
      const obj = Array.isArray(team.objectives_from_scoreboard_order)
        ? (Number(team.objectives_from_scoreboard_order[2]) || 0) +
          (Number(team.objectives_from_scoreboard_order[3]) || 0)
        : 0;
      acc.objectives += obj;

      const towers = Array.isArray(team.objectives_from_scoreboard_order)
        ? Number(team.objectives_from_scoreboard_order[0]) || 0
        : typeof (team as any)?.misc?.towers_destroyed === 'number'
          ? Number((team as any)?.misc?.towers_destroyed)
          : 0;
      acc.towers += towers;

      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .sort(
      (a, b) =>
        b[1].uniqueChamps.size - a[1].uniqueChamps.size ||
        b[1].games - a[1].games,
    )
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      const value = acc.uniqueChamps.size;
      return {
        teamId,
        label,
        icon,
        value,
        percent: undefined,
        games: acc.games,
        subtitle: `Games: ${acc.games}`,
      };
    });

  return { uniqueChamps: leaders };
}

export function buildTeamLongestGameLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    const duration = resolveDurationSeconds(game);
    if (duration <= 0) continue;

    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;
      acc.longestGameSeconds = Math.max(acc.longestGameSeconds, duration);
      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .sort(
      (a, b) =>
        b[1].longestGameSeconds - a[1].longestGameSeconds ||
        b[1].games - a[1].games,
    )
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      return {
        teamId,
        label,
        icon,
        value: acc.longestGameSeconds,
        percent: undefined,
        games: acc.games,
        subtitle: `Games: ${acc.games}`,
      };
    });

  return { longestGame: leaders };
}

export function buildTeamShortestGameLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    const duration = resolveDurationSeconds(game);
    if (duration <= 0) continue;

    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;
      acc.shortestGameSeconds =
        acc.shortestGameSeconds === null
          ? duration
          : Math.min(acc.shortestGameSeconds, duration);
      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .filter(([, acc]) => acc.shortestGameSeconds !== null)
    .sort(
      (a, b) =>
        (a[1].shortestGameSeconds ?? Number.POSITIVE_INFINITY) -
          (b[1].shortestGameSeconds ?? Number.POSITIVE_INFINITY) ||
        b[1].games - a[1].games,
    )
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      return {
        teamId,
        label,
        icon,
        value: acc.shortestGameSeconds ?? 0,
        percent: undefined,
        games: acc.games,
        subtitle: `Games: ${acc.games}`,
      };
    });

  return { shortestGame: leaders };
}

export function buildTeamMostKillsLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;
      const [teamKills] = team.kills_deaths_assists ?? [0, 0, 0];
      acc.kills += Number(teamKills) || 0;
      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .sort((a, b) => b[1].kills - a[1].kills || b[1].games - a[1].games)
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      return {
        teamId,
        label,
        icon,
        value: acc.kills,
        percent: undefined,
        games: acc.games,
        subtitle: `Per game: ${(acc.games > 0 ? acc.kills / acc.games : 0).toFixed(1)} · Games: ${acc.games}`,
      };
    });

  return { mostKills: leaders };
}

export function buildTeamObjectivesLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;

      const obj = Array.isArray(team.objectives_from_scoreboard_order)
        ? (Number(team.objectives_from_scoreboard_order[2]) || 0) +
          (Number(team.objectives_from_scoreboard_order[3]) || 0)
        : 0;
      acc.objectives += obj;

      const towers = Array.isArray(team.objectives_from_scoreboard_order)
        ? Number(team.objectives_from_scoreboard_order[0]) || 0
        : typeof (team as any)?.misc?.towers_destroyed === 'number'
          ? Number((team as any)?.misc?.towers_destroyed)
          : 0;
      acc.towers += towers;

      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .sort(
      (a, b) => b[1].objectives - a[1].objectives || b[1].games - a[1].games,
    )
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      return {
        teamId,
        label,
        icon,
        value: acc.objectives,
        percent: undefined,
        games: acc.games,
        subtitle: `Per game: ${(acc.games > 0 ? acc.objectives / acc.games : 0).toFixed(1)} · Games: ${acc.games}`,
      };
    });

  return { objectives: leaders };
}

export function buildTeamTowersLeaderboard(
  games: LoadedGame[],
  catalog?: TeamCatalog,
) {
  const teams = new Map<string, TeamAccumulator>();

  for (const game of games) {
    game.teams.forEach((team, teamIndex) => {
      const teamId = normalizeTeamId(team, teamIndex);
      const acc = teams.get(teamId) ?? createTeam(teamId);
      acc.games += 1;

      const towers = Array.isArray(team.objectives_from_scoreboard_order)
        ? Number(team.objectives_from_scoreboard_order[0]) || 0
        : typeof (team as any)?.misc?.towers_destroyed === 'number'
          ? Number((team as any)?.misc?.towers_destroyed)
          : 0;
      acc.towers += towers;

      teams.set(teamId, acc);
    });
  }

  const leaders = Array.from(teams.entries())
    .sort((a, b) => b[1].towers - a[1].towers || b[1].games - a[1].games)
    .slice(0, TOP_N)
    .map(([teamId, acc]) => {
      const { label, icon } = teamLabel(
        games
          .find((g) =>
            g.teams.some((t, idx) => normalizeTeamId(t, idx) === teamId),
          )
          ?.teams.find((t, idx) => normalizeTeamId(t, idx) === teamId),
        teamId,
        catalog,
      );
      return {
        teamId,
        label,
        icon,
        value: acc.towers,
        percent: undefined,
        games: acc.games,
        subtitle: `Per game: ${(acc.games > 0 ? acc.towers / acc.games : 0).toFixed(1)} · Games: ${acc.games}`,
      };
    });

  return { towers: leaders };
}
