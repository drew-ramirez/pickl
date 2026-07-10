import {
  getTournament,
  type TournamentSummary,
} from '$lib/server/mongo/tournaments/repository';
import { getFirstRoundConfig } from '$lib/server/mongo/brackets/config-repository';
import { getBracketResults } from '$lib/server/mongo/brackets/results-repository';
import { generateSingle } from '$lib/utils/bracket-engine/single';
import { generateDouble } from '$lib/utils/bracket-engine/double';
import { initSwiss, pairSwiss } from '$lib/utils/bracket-engine/swiss';
import { isFirstRoundMatch } from '$lib/utils/bracket-engine/first-round';
import { slotOf } from '$lib/utils/bracket-engine/utils';
import type { Match, Team, ConfigState, FormatId } from '$lib/types/bracket';
import type {
  KnockoutMatchSnapshot,
  KnockoutBracketSnapshot,
} from '$lib/types/knockouts';

interface KnockoutSnapshotOptions {
  collectionId: string;
  tournamentId: string;
}

export async function buildKnockoutBracketSnapshot(
  options: KnockoutSnapshotOptions,
): Promise<KnockoutBracketSnapshot | null> {
  const tournament = await getTournament(
    options.collectionId,
    options.tournamentId,
  );
  if (!tournament) return null;
  const stage = tournament.stages?.[0];
  const format = mapStageFormat(stage?.format);
  const teams = teamsFromDocument(tournament);
  const firstRound = await getFirstRoundConfig(
    options.collectionId,
    options.tournamentId,
    stage?.stageId,
  );
  const config = createDefaultConfig(firstRound?.bestOfByRound ?? undefined);

  let matches: Match[] = [];
  if (format === 'single') {
    const generated = generateSingle(teams, config);
    matches = generated.matches;
  } else if (format === 'double') {
    const generated = generateDouble(teams, config);
    matches = generated.matches;
  } else {
    const swiss = pairSwiss(initSwiss(teams, 5, config), config);
    matches = swiss.pairings;
  }
  if (firstRound?.firstRound?.length) {
    const overrideMap = new Map(
      firstRound.firstRound.map((entry) => [entry.matchId, entry]),
    );
    matches = matches.map((match) => {
      if (!isFirstRoundMatch(match)) return match;
      const override = overrideMap.get(match.id);
      if (!override) return match;
      return {
        ...match,
        a: slotOf(override.teamAId ?? 'BYE'),
        b: slotOf(override.teamBId ?? 'BYE'),
      };
    });
  }

  const results = await getBracketResults(
    options.collectionId,
    options.tournamentId,
    stage?.stageId,
  );
  if (results?.matches?.length) {
    const resultMap = new Map(
      results.matches.map((entry) => [entry.matchId, entry]),
    );
    matches = matches.map((match) => {
      const entry = resultMap.get(match.id);
      if (!entry) return match;
      const winner = determineWinner(match.bo, entry.a, entry.b);
      return {
        ...match,
        result: { a: entry.a, b: entry.b, winner },
      };
    });
  }

  const matchLabels = new Map<string, string>();
  matches.forEach((match, index) => {
    matchLabels.set(match.id, `Match ${index + 1}`);
  });

  return {
    stageId: stage?.stageId ?? null,
    format,
    matches: matches.map((match) => ({
      matchId: match.id,
      label: matchLabels.get(match.id) ?? match.id,
      round: match.round,
      lane: match.lane,
      bo: match.bo,
      a: match.a,
      b: match.b,
      result: match.result,
    })),
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
  };
}

function determineWinner(
  bo: 1 | 3 | 5,
  aScore: number,
  bScore: number,
): 'a' | 'b' | null {
  const required = Math.floor(bo / 2) + 1;
  if (aScore >= required && aScore > bScore) return 'a';
  if (bScore >= required && bScore > aScore) return 'b';
  return null;
}

function mapStageFormat(format?: string | null): FormatId {
  const lower = (format ?? '').toLowerCase();
  if (lower.startsWith('double')) return 'double';
  if (lower.startsWith('swiss')) return 'swiss';
  return 'single';
}

function teamsFromDocument(summary: TournamentSummary): Team[] {
  const incoming = summary.teams ?? [];
  return incoming.map((team, index) => ({
    id: team.id || `team-${index + 1}`,
    name: team.name || `Team ${index + 1}`,
    seed: index + 1,
  }));
}

function createDefaultConfig(
  bestOfByRound?: Record<string, string> | undefined,
): ConfigState {
  const cfg: ConfigState = {
    seriesDefault: 'bo3',
    bestOfByRound: { 1: 'bo3' },
    thirdPlaceMatch: false,
  };
  if (bestOfByRound && typeof bestOfByRound === 'object') {
    for (const [roundKey, series] of Object.entries(bestOfByRound)) {
      const round = Number(roundKey);
      if (!Number.isFinite(round) || round <= 0) continue;
      if (series !== 'bo1' && series !== 'bo3' && series !== 'bo5') continue;
      cfg.bestOfByRound[round] = series;
    }
  }
  return cfg;
}
