import {
  DEFAULT_TEAM_NAMES,
  TEAM_ORDER,
  clonePayload,
  createDefaultObjectives,
  createEmptyPlayers,
  objectivesArrayToRecord,
} from './domain';
import { isJsonObject } from './types';
import type {
  JsonObject,
  JsonValue,
  ParserResult,
  ScreenshotDraftResult,
  ScreenshotParserResult,
  DraftIdentityEnrichment,
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from './types';

export type HydratedParserState = {
  players: PlayerRow[];
  teamNames: Record<TeamSide, string>;
  displayNames: Record<TeamSide, string>;
  assignments: Record<string, JsonObject>;
  objectives: Record<TeamSide, TeamObjectives>;
  bans: Record<TeamSide, string[]>;
};

export function hydrateFromParser(params: {
  payload: ScreenshotParserResult;
  uuid: () => string;
  currentTeamObjectives: Record<TeamSide, TeamObjectives>;
  identityEnrichment?: DraftIdentityEnrichment | null;
}): HydratedParserState {
  const { payload, currentTeamObjectives } = params;
  if (payload.result_kind === 'screenshot_draft') {
    return hydrateDraftFromParser({
      payload,
      currentTeamObjectives,
      identityEnrichment: params.identityEnrichment,
    });
  }
  let legacyRowIndex = 0;
  const template = createEmptyPlayers(() => {
    const side = legacyRowIndex < 5 ? 'blue' : 'red';
    const slot = legacyRowIndex % 5;
    legacyRowIndex += 1;
    return `legacy-${side}:${slot}`;
  });
  const names = { ...DEFAULT_TEAM_NAMES };
  const displayNames: Record<TeamSide, string> = { ...DEFAULT_TEAM_NAMES };
  const teams = payload.teams ?? [];
  const statAssignments: Record<string, JsonObject> = {};
  const objectivesDraft = createDefaultObjectives();
  const bansDraft: Record<TeamSide, string[]> = {
    blue: Array(5).fill(''),
    red: Array(5).fill(''),
  };

  teams.slice(0, TEAM_ORDER.length).forEach((team, index) => {
    const side = TEAM_ORDER[index];
    if (team?.name) names[side] = team.name;
    if (team?.displayName) displayNames[side] = team.displayName;
    const parsedObjectives = objectivesArrayToRecord(
      team?.objectives_from_scoreboard_order,
    );
    const hasParserObjectives =
      Array.isArray(team?.objectives_from_scoreboard_order) &&
      team.objectives_from_scoreboard_order.length > 0;
    objectivesDraft[side] = hasParserObjectives
      ? parsedObjectives
      : currentTeamObjectives[side];
    if (Array.isArray(team.bans)) {
      bansDraft[side] = Array.from({ length: 5 }, (_, banIndex) => {
        const value = team.bans?.[banIndex];
        return typeof value === 'string' ? value : '';
      });
    }
    const roster = team.players?.slice(0, 5) ?? [];
    roster.forEach((entry, slotIndex: number) => {
      const abs = side === 'blue' ? slotIndex : 5 + slotIndex;
      const combat = isJsonObject(entry.combat) ? entry.combat : {};
      const income = isJsonObject(entry.income_and_minions)
        ? entry.income_and_minions
        : {};
      const damage = isJsonObject(entry.damage_dealt) ? entry.damage_dealt : {};
      const text = (value: JsonValue | undefined) =>
        typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : '';
      const row = {
        id: `legacy-${side}:${slotIndex}`,
        team: side,
        slot: slotIndex + 1,
        champion: entry.champion ?? '',
        summoner: entry.summoner ?? '',
        kda: text(combat.kda),
        cs: text(income.minions_killed),
        gold: text(income.gold_earned),
        damage: text(damage.total_to_champions),
      };
      template[abs] = row;
      statAssignments[row.id] = clonePayload(entry);
    });
  });

  return {
    players: template,
    teamNames: names,
    displayNames,
    assignments: statAssignments,
    objectives: objectivesDraft,
    bans: bansDraft,
  };
}

function hydrateDraftFromParser(params: {
  payload: ScreenshotDraftResult;
  currentTeamObjectives: Record<TeamSide, TeamObjectives>;
  identityEnrichment?: DraftIdentityEnrichment | null;
}): HydratedParserState {
  const { payload, currentTeamObjectives, identityEnrichment } = params;
  const team1Side =
    payload.orientation.team1_side === 'Red Side' ? 'red' : 'blue';
  const sideForPhysical = (physicalTeam: 'team1' | 'team2'): TeamSide =>
    physicalTeam === 'team1'
      ? team1Side
      : team1Side === 'blue'
        ? 'red'
        : 'blue';
  const players: PlayerRow[] = [];
  const assignments: Record<string, JsonObject> = {};
  for (const observation of payload.rows) {
    const team = sideForPhysical(observation.physical_team);
    const stats = clonePayload(observation.stats);
    const combat = isJsonObject(stats.combat) ? stats.combat : {};
    const income = isJsonObject(stats.income_and_minions)
      ? stats.income_and_minions
      : {};
    const damage = isJsonObject(stats.damage_dealt) ? stats.damage_dealt : {};
    const candidatePuuid =
      identityEnrichment?.byRowId[observation.row_id]?.suggestedPuuid ?? null;
    const identity = candidatePuuid
      ? identityEnrichment?.options.find(
          (option) => option.puuid === candidatePuuid,
        )
      : null;
    const champion =
      observation.champion_match?.status === 'accepted' &&
      typeof observation.champion_match.champion === 'string'
        ? observation.champion_match.champion
        : '';
    const summoner =
      identity?.riotId || observation.observed_name.value?.trim() || '';
    const text = (value: JsonValue | undefined) =>
      typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : '';
    const row: PlayerRow = {
      id: observation.row_id,
      team,
      slot: observation.slot + 1,
      champion,
      summoner,
      kda: text(combat.kda),
      cs: text(income.minions_killed),
      gold: text(income.gold_earned),
      damage: text(damage.total_to_champions),
      selectedPuuid: candidatePuuid,
    };
    players.push(row);
    assignments[row.id] = {
      ...stats,
      team: team === 'blue' ? 'Blue Side' : 'Red Side',
      summoner,
      champion: champion || null,
    };
  }
  players.sort(
    (left, right) =>
      TEAM_ORDER.indexOf(left.team) - TEAM_ORDER.indexOf(right.team) ||
      left.slot - right.slot,
  );

  const objectives = createDefaultObjectives();
  const bans: Record<TeamSide, string[]> = {
    blue: Array(5).fill(''),
    red: Array(5).fill(''),
  };
  for (const physicalTeam of ['team1', 'team2'] as const) {
    const side = sideForPhysical(physicalTeam);
    const teamValue = payload.physical_teams[physicalTeam];
    const team = isJsonObject(teamValue) ? teamValue : {};
    const objectiveValues = Array.isArray(team.objectives_from_scoreboard_order)
      ? team.objectives_from_scoreboard_order.map((value) =>
          typeof value === 'number' ? value : undefined,
        )
      : undefined;
    objectives[side] = objectiveValues
      ? objectivesArrayToRecord(objectiveValues as number[])
      : currentTeamObjectives[side];
    if (Array.isArray(team.bans)) {
      const teamBans = team.bans;
      bans[side] = Array.from({ length: 5 }, (_, index) => {
        const match = teamBans[index];
        return isJsonObject(match) &&
          match.status === 'accepted' &&
          typeof match.champion === 'string'
          ? match.champion
          : '';
      });
    }
  }

  return {
    players,
    teamNames: { ...DEFAULT_TEAM_NAMES },
    displayNames: { ...DEFAULT_TEAM_NAMES },
    assignments,
    objectives,
    bans,
  };
}
