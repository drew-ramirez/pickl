import { TEAM_ORDER, buildObjectiveArray, clonePayload, numericFromString } from './domain';
import type { PlayerRow, TeamObjectives, TeamSide } from './types';

type TournamentSelection = {
	tournamentId: string;
	name: string;
} | null;

type StageSelection = {
	stageId: string;
} | null;

export function applyScreenshotOverridesToPayload(params: {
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
		firstBloodId
	} = params;
	const clone = clonePayload(basePayload);
	const playersByTeam = new Map<string, PlayerRow[]>();
	players.forEach((p) => {
		const label = teamNames[p.team];
		if (!playersByTeam.has(label)) playersByTeam.set(label, []);
		playersByTeam.get(label)!.push(p);
	});

	if (Array.isArray(clone.teams)) {
		clone.teams = clone.teams.map((team: any, idx: number) => {
			const overrides = playersByTeam.get(team?.name ?? '');
			const sorted = overrides ? [...overrides].sort((a, b) => a.slot - b.slot) : [];
			const updatedPlayers = (team.players ?? []).map((entry: any, i: number) => {
				const override = sorted[i];
				if (!override) return entry;
				const assigned = playerStatAssignments[override.id] ?? entry;
				const base = clonePayload(assigned ?? {});
				const isFirstBlood = firstBloodId === override.id;
				return {
					...base,
					team: team?.name ?? base.team,
					summoner: override.summoner,
					champion: override.champion,
					combat: {
						...(base.combat ?? {}),
						kda: override.kda || base.combat?.kda,
						firstblood: isFirstBlood
					},
					income_and_minions: {
						...(base.income_and_minions ?? {}),
						gold_earned: numericFromString(override.gold, base.income_and_minions?.gold_earned),
						minions_killed: numericFromString(override.cs, base.income_and_minions?.minions_killed)
					},
					damage_dealt: {
						...(base.damage_dealt ?? {}),
						total_to_champions: numericFromString(
							override.damage,
							base.damage_dealt?.total_to_champions
						)
					},
					misc: {
						...(base.misc ?? {})
					}
				};
			});
			const sideKey =
				team?.name === teamNames.blue
					? 'blue'
					: team?.name === teamNames.red
						? 'red'
						: TEAM_ORDER[idx];
			const objectiveInput = sideKey ? teamObjectives[sideKey] : undefined;
			const objectivesArray = buildObjectiveArray(
				objectiveInput,
				team.objectives_from_scoreboard_order
			);
			const nextTeam = {
				...team,
				players: updatedPlayers,
				objectives_from_scoreboard_order: objectivesArray
			};
			const displayName = teamDisplayNames[sideKey]?.trim?.();
			if (displayName) nextTeam.displayName = displayName;
			return nextTeam;
		});
	}

	return clone;
}

export function buildScreenshotGamePayload(params: {
	parserResult: Record<string, any> | null;
	collectionId: string;
	saveScope: 'pickup' | 'tournament';
	selectedTournament: TournamentSelection;
	selectedStage: StageSelection;
	saveSlug: string;
	players: PlayerRow[];
	playerStatAssignments: Record<string, any>;
	teamNames: Record<TeamSide, string>;
	teamDisplayNames: Record<TeamSide, string>;
	teamObjectives: Record<TeamSide, TeamObjectives>;
	firstBloodId: string | null;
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
		firstBloodId
	} = params;
	if (!parserResult) return null;

	const payload = applyScreenshotOverridesToPayload({
		basePayload: parserResult,
		players,
		playerStatAssignments,
		teamNames,
		teamDisplayNames,
		teamObjectives,
		firstBloodId
	});
	if (collectionId) {
		payload.collectionId = collectionId;
		delete payload.collectionIds;
		delete payload.leagueId;
	}
	payload.scope = saveScope;
	payload.tournamentId =
		saveScope === 'tournament' && selectedTournament ? selectedTournament.tournamentId : null;
	payload.tournamentName =
		saveScope === 'tournament' && selectedTournament ? selectedTournament.name : null;
	payload.tournamentStageId =
		saveScope === 'tournament' && selectedStage ? selectedStage.stageId : null;
	if (saveSlug.trim().length) payload.slug = saveSlug.trim();
	payload.sources = Array.isArray(payload.sources) ? payload.sources : [];
	payload.sources.push({ type: 'upload', reference: 'screenshot-import' });
	return payload;
}
