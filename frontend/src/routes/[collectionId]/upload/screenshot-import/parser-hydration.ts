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
  payload: ParserResult;
  uuid: () => string;
  currentTeamObjectives: Record<TeamSide, TeamObjectives>;
}): HydratedParserState {
  const { payload, uuid, currentTeamObjectives } = params;
  const template = createEmptyPlayers(uuid);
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
        id: uuid(),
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
