import {
  TEAM_ORDER,
  buildObjectiveArray,
  clonePayload,
  numericFromString,
} from './domain';
import { isJsonObject } from './types';
import type {
  JsonObject,
  JsonValue,
  ParserPlayer,
  ParserResult,
  ParserTeam,
  PlayerRow,
  ScreenshotConfig,
  TeamObjectives,
  TeamSide,
} from './types';

type TournamentSelection = {
  tournamentId: string;
  name: string;
} | null;

type StageSelection = {
  stageId: string;
} | null;

export function applyScreenshotOverridesToPayload(params: {
  basePayload: ParserResult;
  players: PlayerRow[];
  playerStatAssignments: Record<string, JsonObject>;
  teamNames: Record<TeamSide, string>;
  teamDisplayNames: Record<TeamSide, string>;
  teamObjectives: Record<TeamSide, TeamObjectives>;
  firstBloodId: string | null;
  config: ScreenshotConfig;
}) {
  const {
    basePayload,
    players,
    playerStatAssignments,
    teamNames,
    teamDisplayNames,
    teamObjectives,
    firstBloodId,
    config,
  } = params;
  const clone = clonePayload(basePayload);
  const playersByTeam = new Map<string, PlayerRow[]>();
  players.forEach((p) => {
    const label = teamNames[p.team];
    if (!playersByTeam.has(label)) playersByTeam.set(label, []);
    playersByTeam.get(label)!.push(p);
  });

  if (clone.teams) {
    clone.teams = clone.teams.map((team, idx: number): ParserTeam => {
      const overrides = playersByTeam.get(team.name ?? '');
      const sorted = overrides
        ? [...overrides].sort((a, b) => a.slot - b.slot)
        : [];
      const updatedPlayers = (team.players ?? []).map(
        (entry, i: number): ParserPlayer => {
          const override = sorted[i];
          if (!override) return entry;
          const assigned = playerStatAssignments[override.id] ?? entry;
          const base = clonePayload(assigned);
          const combat = isJsonObject(base.combat) ? base.combat : {};
          const income = isJsonObject(base.income_and_minions)
            ? base.income_and_minions
            : {};
          const damage = isJsonObject(base.damage_dealt)
            ? base.damage_dealt
            : {};
          const misc = isJsonObject(base.misc) ? base.misc : {};
          const numericInput = (value: JsonValue | undefined) =>
            typeof value === 'string' || typeof value === 'number'
              ? value
              : undefined;
          const isFirstBlood = firstBloodId === override.id;
          return {
            ...base,
            team: team.name ?? (typeof base.team === 'string' ? base.team : ''),
            summoner: override.summoner,
            champion: override.champion,
            combat: {
              ...combat,
              kda: override.kda || combat.kda || '',
              firstblood: isFirstBlood,
            },
            income_and_minions: {
              ...income,
              gold_earned: numericFromString(
                override.gold,
                numericFromString(numericInput(income.gold_earned), 0),
              ),
              minions_killed: numericFromString(
                override.cs,
                numericFromString(numericInput(income.minions_killed), 0),
              ),
            },
            damage_dealt: {
              ...damage,
              total_to_champions: numericFromString(
                override.damage,
                numericFromString(numericInput(damage.total_to_champions), 0),
              ),
            },
            misc: { ...misc },
          } as ParserPlayer;
        },
      );
      const sideKey =
        team.name === teamNames.blue
          ? 'blue'
          : team.name === teamNames.red
            ? 'red'
            : TEAM_ORDER[idx];
      const objectiveInput = sideKey ? teamObjectives[sideKey] : undefined;
      const objectivesArray = buildObjectiveArray(
        objectiveInput,
        team.objectives_from_scoreboard_order,
      );
      const nextTeam: ParserTeam = {
        ...team,
        players: updatedPlayers,
        objectives_from_scoreboard_order: objectivesArray,
      };
      if (sideKey === 'blue' || sideKey === 'red') {
        const bans = sideKey === 'blue' ? config.blue_bans : config.red_bans;
        nextTeam.bans = bans.map((ban) => ban.trim() || null);
      }
      const displayName = sideKey ? teamDisplayNames[sideKey]?.trim() : '';
      if (displayName) nextTeam.displayName = displayName;
      return nextTeam;
    });
  }

  return clone;
}

export function buildScreenshotGamePayload(params: {
  parserResult: ParserResult | null;
  collectionId: string;
  saveScope: 'pickup' | 'tournament';
  selectedTournament: TournamentSelection;
  selectedStage: StageSelection;
  saveSlug: string;
  players: PlayerRow[];
  playerStatAssignments: Record<string, JsonObject>;
  teamNames: Record<TeamSide, string>;
  teamDisplayNames: Record<TeamSide, string>;
  teamObjectives: Record<TeamSide, TeamObjectives>;
  firstBloodId: string | null;
  config: ScreenshotConfig;
  pendingMatchId?: string | null;
}) {
  const {
    parserResult,
    collectionId,
    saveScope,
    selectedTournament,
    selectedStage,
    saveSlug,
    players,
    playerStatAssignments,
    teamNames,
    teamDisplayNames,
    teamObjectives,
    firstBloodId,
    config,
    pendingMatchId,
  } = params;
  if (!parserResult) return null;

  const payload = applyScreenshotOverridesToPayload({
    basePayload: parserResult,
    players,
    playerStatAssignments,
    teamNames,
    teamDisplayNames,
    teamObjectives,
    firstBloodId,
    config,
  });
  if (collectionId) {
    payload.collectionId = collectionId;
    delete payload.collectionIds;
    delete payload.leagueId;
  }
  payload.scope = saveScope;
  payload.tournamentId =
    saveScope === 'tournament' && selectedTournament
      ? selectedTournament.tournamentId
      : null;
  payload.tournamentName =
    saveScope === 'tournament' && selectedTournament
      ? selectedTournament.name
      : null;
  payload.tournamentStageId =
    saveScope === 'tournament' && selectedStage ? selectedStage.stageId : null;
  if (saveSlug.trim().length) payload.slug = saveSlug.trim();
  payload.sources = Array.isArray(payload.sources) ? payload.sources : [];
  payload.sources.push({ type: 'upload', reference: 'screenshot-import' });
  if (pendingMatchId) {
    payload.pendingMatchId = pendingMatchId;
    payload.sources.push({ type: 'pending-match', reference: pendingMatchId });
  }
  return payload;
}
