import {
	DEFAULT_TEAM_NAMES,
	TEAM_ORDER,
	clonePayload,
	createDefaultObjectives,
	createEmptyPlayers,
	objectivesArrayToRecord
} from './domain';
import type { PlayerRow, TeamObjectives, TeamSide } from './types';

export type HydratedParserState = {
	players: PlayerRow[];
	teamNames: Record<TeamSide, string>;
	displayNames: Record<TeamSide, string>;
	assignments: Record<string, any>;
	objectives: Record<TeamSide, TeamObjectives>;
};

export function hydrateFromParser(params: {
	payload: Record<string, any>;
	uuid: () => string;
	currentTeamObjectives: Record<TeamSide, TeamObjectives>;
}): HydratedParserState {
	const { payload, uuid, currentTeamObjectives } = params;
	const template = createEmptyPlayers(uuid);
	const names = { ...DEFAULT_TEAM_NAMES };
	const displayNames: Record<TeamSide, string> = { ...DEFAULT_TEAM_NAMES };
	const teams = Array.isArray(payload?.teams) ? payload.teams : [];
	const statAssignments: Record<string, any> = {};
	const objectivesDraft = createDefaultObjectives();

	teams.slice(0, TEAM_ORDER.length).forEach((team, index) => {
		const side = TEAM_ORDER[index];
		if (team?.name) names[side] = team.name;
		if (team?.displayName) displayNames[side] = team.displayName;
		const parsedObjectives = objectivesArrayToRecord(team?.objectives_from_scoreboard_order);
		const hasParserObjectives =
			Array.isArray(team?.objectives_from_scoreboard_order) &&
			team.objectives_from_scoreboard_order.length > 0;
		objectivesDraft[side] = hasParserObjectives ? parsedObjectives : currentTeamObjectives[side];
		const roster = Array.isArray(team?.players) ? team.players.slice(0, 5) : [];
		roster.forEach((entry: any, slotIndex: number) => {
			const abs = side === 'blue' ? slotIndex : 5 + slotIndex;
			const row = {
				id: uuid(),
				team: side,
				slot: slotIndex + 1,
				champion: entry?.champion ?? '',
				summoner: entry?.summoner ?? '',
				kda: entry?.combat?.kda ?? '',
				cs: entry?.income_and_minions?.minions_killed?.toString?.() ?? '',
				gold: entry?.income_and_minions?.gold_earned?.toString?.() ?? '',
				damage: entry?.damage_dealt?.total_to_champions?.toString?.() ?? ''
			};
			template[abs] = row;
			statAssignments[row.id] = clonePayload(entry ?? {});
		});
	});

	return {
		players: template,
		teamNames: names,
		displayNames,
		assignments: statAssignments,
		objectives: objectivesDraft
	};
}
