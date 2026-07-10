import {
  TEAM_ORDER,
  buildObjectiveArray,
  clonePayload,
  numericFromString,
} from '../screenshot-import/domain';
import type {
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from '../screenshot-import/types';

export function normalizeSlotsByTeam(current: PlayerRow[]): PlayerRow[] {
  const bySide: Record<TeamSide, PlayerRow[]> = { blue: [], red: [] };
  current.forEach((p) => bySide[p.team].push(p));
  const resorted: PlayerRow[] = [];
  (TEAM_ORDER as TeamSide[]).forEach((side) => {
    const sorted = bySide[side]
      .sort((a, b) => a.slot - b.slot || a.summoner.localeCompare(b.summoner))
      .map((p, idx) => ({ ...p, slot: idx + 1 }));
    resorted.push(...sorted);
  });
  return resorted;
}

export function swapPlayersWithAssignments(
  players: PlayerRow[],
  assignments: Record<string, any>,
  firstId: string,
  secondId: string,
): { players: PlayerRow[]; assignments: Record<string, any> } {
  const firstIndex = players.findIndex((p) => p.id === firstId);
  const secondIndex = players.findIndex((p) => p.id === secondId);
  if (firstIndex === -1 || secondIndex === -1) return { players, assignments };

  const nextPlayers = [...players];
  const first = nextPlayers[firstIndex];
  const second = nextPlayers[secondIndex];
  const crossTeam = first.team !== second.team;

  nextPlayers[firstIndex] = {
    ...first,
    champion: second.champion,
    summoner: second.summoner,
    team: crossTeam ? second.team : first.team,
    slot: crossTeam ? second.slot : first.slot,
  };
  nextPlayers[secondIndex] = {
    ...second,
    champion: first.champion,
    summoner: first.summoner,
    team: crossTeam ? first.team : second.team,
    slot: crossTeam ? first.slot : second.slot,
  };

  const nextAssignments = { ...assignments };
  const firstBlock = nextAssignments[first.id];
  const secondBlock = nextAssignments[second.id];
  nextAssignments[first.id] = secondBlock;
  nextAssignments[second.id] = firstBlock;

  return {
    players: crossTeam ? normalizeSlotsByTeam(nextPlayers) : nextPlayers,
    assignments: nextAssignments,
  };
}

export function swapStatsWithAssignments(
  players: PlayerRow[],
  assignments: Record<string, any>,
  firstId: string,
  secondId: string,
): { players: PlayerRow[]; assignments: Record<string, any> } {
  const first = players.find((p) => p.id === firstId);
  const second = players.find((p) => p.id === secondId);
  if (!first || !second) return { players, assignments };

  const crossTeam = first.team !== second.team;
  const updatedPlayers = players.map((p) => {
    if (p.id === first.id)
      return {
        ...p,
        kda: second.kda,
        cs: second.cs,
        gold: second.gold,
        damage: second.damage,
        team: crossTeam ? second.team : first.team,
        slot: crossTeam ? second.slot : first.slot,
      };
    if (p.id === second.id)
      return {
        ...p,
        kda: first.kda,
        cs: first.cs,
        gold: first.gold,
        damage: first.damage,
        team: crossTeam ? first.team : second.team,
        slot: crossTeam ? first.slot : second.slot,
      };
    return p;
  });

  const nextAssignments = { ...assignments };
  const firstBlock = nextAssignments[first.id];
  const secondBlock = nextAssignments[second.id];
  nextAssignments[first.id] = secondBlock;
  nextAssignments[second.id] = firstBlock;

  return {
    players: crossTeam ? normalizeSlotsByTeam(updatedPlayers) : updatedPlayers,
    assignments: nextAssignments,
  };
}

export function applyOverridesToPayload(params: {
  basePayload: Record<string, any>;
  players: PlayerRow[];
  playerStatAssignments: Record<string, any>;
  teamNames: Record<TeamSide, string>;
  teamDisplayNames: Record<TeamSide, string>;
  teamObjectives: Record<TeamSide, TeamObjectives>;
  firstBloodId: string | null;
}) {
  const {
    basePayload,
    players,
    playerStatAssignments,
    teamNames,
    teamDisplayNames,
    teamObjectives,
    firstBloodId,
  } = params;

  const clone = clonePayload(basePayload);
  const playersBySide = new Map<TeamSide, PlayerRow[]>();
  players.forEach((p) => {
    const side = p.team;
    if (!playersBySide.has(side)) playersBySide.set(side, []);
    playersBySide.get(side)!.push(p);
  });
  const assignmentById = new Map<string, any>();
  const assignmentBySummoner = new Map<string, any>();
  Object.entries(playerStatAssignments).forEach(([key, value]) => {
    assignmentById.set(key, value);
    if (typeof (value as any)?.summoner === 'string') {
      assignmentBySummoner.set(
        (value as any).summoner.trim().toLowerCase(),
        value,
      );
    }
  });

  if (Array.isArray(clone.teams)) {
    clone.teams = clone.teams.map((team: any, idx: number) => {
      const sideKey = TEAM_ORDER[idx];
      const overrides = playersBySide.get(sideKey);
      if (!overrides) return team;
      const sortedOverrides = [...overrides].sort((a, b) => a.slot - b.slot);

      const updatedPlayers = sortedOverrides.map((override) => {
        const summonerKey =
          typeof override?.summoner === 'string'
            ? override.summoner.trim().toLowerCase()
            : '';
        const fromId =
          assignmentById.get(override.id) ??
          assignmentById.get(override.summoner ?? '');
        // Prefer assignments keyed by row id so swaps carry the entire stat block; fall back to summoner match.
        const fromSummoner = summonerKey
          ? assignmentBySummoner.get(summonerKey)
          : null;
        const assigned = fromId ?? fromSummoner ?? {};
        const base = clonePayload(assigned);
        const assignedFirst =
          (base as any)?.combat?.first_blood ??
          (base as any)?.combat?.firstblood ??
          (base as any)?.misc?.firstblood ??
          false;
        const isFirstBlood = firstBloodId
          ? firstBloodId === override.id
          : Boolean(assignedFirst);

        return {
          ...base,
          team: team?.name ?? base.team,
          summoner: override.summoner ?? base.summoner,
          champion: override.champion ?? base.champion,
          combat: {
            ...(base as any).combat,
            kda: override.kda || (base as any).combat?.kda,
            first_blood: isFirstBlood,
            first_blood_kill: isFirstBlood,
          },
          misc: {
            ...(base as any).misc,
            firstblood: isFirstBlood,
          },
        };
      });
      const objectiveInput = sideKey ? teamObjectives[sideKey] : undefined;
      const objectivesArray = objectiveInput
        ? buildObjectiveArray(
            objectiveInput,
            team.objectives_from_scoreboard_order,
          )
        : team.objectives_from_scoreboard_order;
      const displayName = teamDisplayNames[sideKey]?.trim?.();

      return {
        ...team,
        players: updatedPlayers,
        objectives_from_scoreboard_order: objectivesArray,
        ...(displayName ? { displayName } : {}),
      };
    });
  }

  return clone;
}
