import { writable, get } from 'svelte/store';
import {
  loadBracketPreset,
  setFirstRoundMatchups,
  loadSavedResults,
  getPendingResultsSnapshot,
  markResultsSaved,
  config,
  getFirstRoundMatchups,
  hasUnsavedRoundRules,
  markRoundRulesSaved,
} from '$lib/stores/bracket';
import type { FormatId, Team, SeriesId } from '$lib/types/bracket';
import {
  fetchBracketConfig,
  saveBracketConfig,
} from '$lib/utils/bracket-config-api';
import {
  fetchBracketResults,
  saveBracketResults,
} from '$lib/utils/bracket-results-api';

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

function normalizeBestOfMap(
  input?: Record<string, string | null | undefined>,
): Record<number, SeriesId> | undefined {
  if (!input) return undefined;
  const normalized: Record<number, SeriesId> = {};
  for (const [roundKey, value] of Object.entries(input)) {
    if (!value) continue;
    const lower = value.toLowerCase();
    if (lower !== 'bo1' && lower !== 'bo3' && lower !== 'bo5') continue;
    const round = Number(roundKey);
    if (!Number.isFinite(round) || round <= 0) continue;
    normalized[round] = lower as SeriesId;
  }
  return Object.keys(normalized).length ? normalized : undefined;
}

function teamsFromDocument(doc: TournamentTeamDocument[]): Team[] {
  return doc.map((team, index) => ({
    id: team.id || `team-${index + 1}`,
    name: team.name || `Team ${index + 1}`,
    seed: index + 1,
  }));
}

export function createLiveBracketController({
  collectionId,
  fetch: customFetch,
  initialTournaments,
}: {
  collectionId: string;
  fetch?: typeof fetch;
  initialTournaments?: LiveTournamentSummary[] | null;
}) {
  const fetcher = customFetch ?? fetch;
  const isBrowser = typeof window !== 'undefined';
  const tournaments = writable<LiveTournamentSummary[]>(
    initialTournaments ?? [],
  );
  const loading = writable(false);
  const hydrating = writable(false);
  const error = writable<string | null>(null);
  const selectedTournamentId = writable<string | null>(null);
  const selectedStageId = writable<string | null>(null);
  let hydrationRequest = 0;
  const savingResults = writable(false);
  const resultsError = writable<string | null>(null);

  async function loadIntoBracket(
    tournament: LiveTournamentSummary | undefined,
    stageId?: string | null,
  ) {
    if (!tournament || !tournament.teams?.length) return;
    const hydrationId = ++hydrationRequest;
    hydrating.set(true);
    const stage = stageId
      ? tournament.stages.find((s) => s.stageId === stageId)
      : tournament.stages[0];
    const format = mapStageFormat(stage?.format);
    const derivedStageId = stage?.stageId ?? stageId ?? null;
    const teams = teamsFromDocument(tournament.teams);

    if (!tournament.tournamentId) return;

    const configPromise = isBrowser
      ? fetchBracketConfig(fetcher, {
          collectionId,
          tournamentId: tournament.tournamentId,
          stageId: derivedStageId,
        }).catch((err) => {
          console.error('Failed to load bracket configuration', err);
          return null;
        })
      : Promise.resolve(null);

    const resultsPromise = isBrowser
      ? fetchBracketResults(fetcher, {
          collectionId,
          tournamentId: tournament.tournamentId,
          stageId: derivedStageId,
        }).catch((err) => {
          console.error('Failed to load bracket results', err);
          return { matches: [] };
        })
      : Promise.resolve({ matches: [] });

    const [config, results] = await Promise.all([
      configPromise,
      resultsPromise,
    ]);

    if (hydrationId !== hydrationRequest) return;

    const bestOfByRound = normalizeBestOfMap(
      config?.bestOfByRound as Record<string, string> | undefined,
    );

    loadBracketPreset({
      teams,
      format,
      seriesDefault: 'bo3',
      bestOfByRound,
    });

    if (config?.matchups?.length) {
      setFirstRoundMatchups(
        config.matchups.map((matchup) => ({
          matchId: matchup.matchId,
          a: matchup.teamAId ?? 'BYE',
          b: matchup.teamBId ?? 'BYE',
        })),
      );
    }

    loadSavedResults(results?.matches ?? []);

    if (hydrationId === hydrationRequest) {
      hydrating.set(false);
    }
  }

  async function loadTournaments() {
    loading.set(true);
    error.set(null);
    try {
      const response = await fetcher(
        `/api/collections/${collectionId}/tournaments`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load tournaments (${response.status})`);
      }
      const result = (await response.json()) as {
        data: LiveTournamentSummary[] | undefined;
      };
      const list = result?.data ?? [];
      tournaments.set(list);
      const currentId = get(selectedTournamentId);
      if (currentId) {
        const stageId = get(selectedStageId);
        const tournament = list.find((t) => t.tournamentId === currentId);
        void loadIntoBracket(tournament, stageId);
      }
    } catch (err) {
      error.set(
        err instanceof Error ? err.message : 'Failed to load tournaments.',
      );
    } finally {
      loading.set(false);
    }
  }

  function selectTournament(
    tournamentId: string | null,
    stageId?: string | null,
  ) {
    selectedTournamentId.set(tournamentId);
    selectedStageId.set(stageId ?? null);
    if (!tournamentId) return;
    const tournament = get(tournaments).find(
      (t) => t.tournamentId === tournamentId,
    );
    void loadIntoBracket(tournament, stageId);
  }

  async function saveResults() {
    const tournamentId = get(selectedTournamentId);
    if (!tournamentId) return false;
    const stageId = get(selectedStageId);
    const matches = getPendingResultsSnapshot();
    const hasRoundRuleChanges = get(hasUnsavedRoundRules);
    if (!hasRoundRuleChanges && matches.length === 0) {
      return false;
    }
    savingResults.set(true);
    resultsError.set(null);
    try {
      if (hasRoundRuleChanges) {
        const cfg = get(config);
        const bestOfPayload: Record<number, SeriesId> = {
          ...(cfg.bestOfByRound ?? {}),
        };
        if (!bestOfPayload[1]) {
          bestOfPayload[1] = cfg.seriesDefault ?? 'bo3';
        }
        const matchups = getFirstRoundMatchups().map((entry) => ({
          matchId: entry.matchId,
          teamAId: entry.a === 'BYE' ? null : entry.a,
          teamBId: entry.b === 'BYE' ? null : entry.b,
        }));
        await saveBracketConfig(fetcher, {
          collectionId,
          tournamentId,
          stageId,
          matchups,
          bestOfByRound: bestOfPayload,
        });
        markRoundRulesSaved();
      }
      if (matches.length) {
        await saveBracketResults(fetcher, {
          collectionId,
          tournamentId,
          stageId,
          matches,
        });
        markResultsSaved();
      } else {
        markResultsSaved();
      }
      return true;
    } catch (err) {
      resultsError.set(
        err instanceof Error ? err.message : 'Failed to save bracket results.',
      );
      throw err;
    } finally {
      savingResults.set(false);
    }
  }

  return {
    tournaments,
    loading,
    error,
    hydrating,
    selectedTournamentId,
    selectedStageId,
    loadTournaments,
    selectTournament,
    saveResults,
    savingResults,
    resultsError,
  };
}
