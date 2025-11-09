import { writable, get } from 'svelte/store';
import { loadBracketPreset, setFirstRoundMatchups } from '$lib/stores/bracket';
import type { FormatId, Team } from '$lib/types/bracket';
import { fetchBracketConfig } from '$lib/utils/bracket-config-api';

interface TournamentStageSummary {
	stageId: string;
	name: string;
	format?: string | null;
}

interface TournamentTeamDocument {
	id: string;
	name: string;
	players?: Array<{
		role?: string | null;
		riotId?: string | null;
		twitchUsername?: string | null;
		puuid?: string | null;
		profileIconId?: number | null;
		summonerName?: string | null;
		tagLine?: string | null;
		lastSyncedAt?: string | Date | null;
	}>;
}

export interface LiveTournamentSummary {
	collectionId: string;
	tournamentId: string;
	name: string;
	description?: string | null;
	slug?: string | null;
	stages: TournamentStageSummary[];
	teams: TournamentTeamDocument[];
	updatedAt?: string | null;
}

function mapStageFormat(format?: string | null): FormatId {
	const lower = (format ?? '').toLowerCase();
	if (lower.startsWith('double')) return 'double';
	if (lower.startsWith('swiss')) return 'swiss';
	return 'single';
}

function teamsFromDocument(doc: TournamentTeamDocument[]): Team[] {
	return doc.map((team, index) => ({
		id: team.id || `team-${index + 1}`,
		name: team.name || `Team ${index + 1}`,
		seed: index + 1
	}));
}

export function createLiveBracketController({
	collectionId,
	fetch: customFetch,
	initialTournaments
}: {
	collectionId: string;
	fetch?: typeof fetch;
	initialTournaments?: LiveTournamentSummary[] | null;
}) {
	const fetcher = customFetch ?? fetch;
	const tournaments = writable<LiveTournamentSummary[]>(initialTournaments ?? []);
	const loading = writable(false);
	const error = writable<string | null>(null);
	const selectedTournamentId = writable<string | null>(null);
	const selectedStageId = writable<string | null>(null);
	let configHydrationRequest = 0;

	async function loadIntoBracket(tournament: LiveTournamentSummary | undefined, stageId?: string | null) {
		if (!tournament || !tournament.teams?.length) return;
		const stage = stageId
			? tournament.stages.find((s) => s.stageId === stageId)
			: tournament.stages[0];
		const format = mapStageFormat(stage?.format);
		const derivedStageId = stage?.stageId ?? stageId ?? null;
		loadBracketPreset({
			teams: teamsFromDocument(tournament.teams),
			format,
			seriesDefault: 'bo3'
		});

		if (!tournament.tournamentId) return;
		const requestId = ++configHydrationRequest;
		try {
			const config = await fetchBracketConfig(fetcher, {
				collectionId,
				tournamentId: tournament.tournamentId,
				stageId: derivedStageId
			});
			if (requestId !== configHydrationRequest) return;
			if (!config?.matchups?.length) return;
			setFirstRoundMatchups(
				config.matchups.map((matchup) => ({
					matchId: matchup.matchId,
					a: matchup.teamAId ?? 'BYE',
					b: matchup.teamBId ?? 'BYE'
				}))
			);
		} catch (err) {
			console.error('Failed to load bracket configuration', err);
		}
	}

	async function loadTournaments() {
		loading.set(true);
		error.set(null);
		try {
			const response = await fetcher(`/api/collections/${collectionId}/tournaments`);
			if (!response.ok) {
				throw new Error(`Failed to load tournaments (${response.status})`);
			}
			const result = (await response.json()) as { data: LiveTournamentSummary[] | undefined };
			const list = result?.data ?? [];
			tournaments.set(list);
			const currentId = get(selectedTournamentId);
			if (currentId) {
				const stageId = get(selectedStageId);
				const tournament = list.find((t) => t.tournamentId === currentId);
				void loadIntoBracket(tournament, stageId);
			}
		} catch (err) {
			error.set(err instanceof Error ? err.message : 'Failed to load tournaments.');
		} finally {
			loading.set(false);
		}
	}

	function selectTournament(tournamentId: string | null, stageId?: string | null) {
		selectedTournamentId.set(tournamentId);
		selectedStageId.set(stageId ?? null);
		if (!tournamentId) return;
		const tournament = get(tournaments).find((t) => t.tournamentId === tournamentId);
		void loadIntoBracket(tournament, stageId);
	}

	return {
		tournaments,
		loading,
		error,
		selectedTournamentId,
		selectedStageId,
		loadTournaments,
		selectTournament
	};
}
