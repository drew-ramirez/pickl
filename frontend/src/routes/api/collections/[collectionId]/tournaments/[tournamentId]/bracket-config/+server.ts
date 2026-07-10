import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getUserCollectionPermission,
  getPermissionUserForSession,
  canManageTournaments,
  hasCollectionAccess,
} from '$lib/server/auth/collection-authorization';
import { hasAdminToken } from '$lib/server/auth/admin-token';
import {
  getFirstRoundConfig,
  saveFirstRoundConfig,
  type FirstRoundMatchupInput,
  type BracketConfigSummary,
} from '$lib/server/mongo/brackets/config-repository';
import {
  getTournament,
  type TournamentSummary,
} from '$lib/server/mongo/tournaments/repository';
import type { ConfigState, FormatId, Team, Match } from '$lib/types/bracket';
import { generateSingle } from '$lib/utils/bracket-engine/single';
import { generateDouble } from '$lib/utils/bracket-engine/double';
import { initSwiss, pairSwiss } from '$lib/utils/bracket-engine/swiss';
import { isFirstRoundMatch } from '$lib/utils/bracket-engine/first-round';

const ensureMongo = () => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }
};

const defaultConfig = (): ConfigState => ({
  seriesDefault: 'bo3',
  bestOfByRound: { 1: 'bo3' },
  thirdPlaceMatch: false,
});

const normalizeStageId = (value?: string | null): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
};

const extractStageId = (
  request: Request,
  fallback?: string | null,
): string | null => {
  const fromQuery = new URL(request.url).searchParams.get('stageId');
  return normalizeStageId(fromQuery ?? fallback ?? null);
};

const formatFromStage = (stageFormat?: string | null): FormatId => {
  const lower = (stageFormat ?? '').toLowerCase();
  if (lower.startsWith('double')) return 'double';
  if (lower.startsWith('swiss')) return 'swiss';
  return 'single';
};

const teamsFromTournament = (tournament: TournamentSummary | null): Team[] => {
  if (!tournament?.teams?.length) return [];
  return tournament.teams.map((team, index) => ({
    id: team.id || `team-${index + 1}`,
    name: team.name || `Team ${index + 1}`,
    seed: index + 1,
  }));
};

const firstRoundFromTeams = (
  teams: Team[],
  format: FormatId,
): FirstRoundMatchupInput => {
  const cfg = defaultConfig();
  let matches: Match[] = [];
  if (format === 'single') {
    matches = generateSingle(teams, cfg).matches;
  } else if (format === 'double') {
    matches = generateDouble(teams, cfg).matches;
  } else {
    const swiss = pairSwiss(initSwiss(teams, 5, cfg), cfg);
    matches = swiss.pairings;
  }
  return matches
    .filter((match) => isFirstRoundMatch(match))
    .map((match) => ({
      matchId: match.id,
      teamAId: 'teamId' in match.a ? match.a.teamId : null,
      teamBId: 'teamId' in match.b ? match.b.teamId : null,
    }));
};

const serializeResponse = (summary: BracketConfigSummary | null) =>
  summary
    ? {
        collectionId: summary.collectionId,
        tournamentId: summary.tournamentId,
        stageId: summary.stageId,
        source: summary.source,
        createdAt: summary.createdAt?.toISOString?.() ?? null,
        updatedAt: summary.updatedAt?.toISOString?.() ?? null,
        matchups: summary.firstRound ?? [],
        bestOfByRound: summary.bestOfByRound ?? undefined,
      }
    : null;

const ensureCollectionAccess = async (
  event: Parameters<RequestHandler>[0],
  collectionId: string,
) => {
  const session = event.locals.session;
  if (!session) return;
  const permissionUser = await getPermissionUserForSession(session);

  const hasAccess =
    Boolean(
      permissionUser && hasCollectionAccess(permissionUser, collectionId),
    ) ||
    Boolean(
      permissionUser &&
        getUserCollectionPermission(permissionUser, collectionId),
    );

  if (!hasAccess) {
    throw error(403, 'You do not have access to this collection.');
  }
};

const resolveStageForFallback = (
  tournament: TournamentSummary | null,
  stageId: string | null,
) => {
  if (!tournament) return null;
  if (stageId) {
    const match = tournament.stages?.find((stage) => stage.stageId === stageId);
    if (match) return match;
  }
  return tournament.stages?.[0] ?? null;
};

export const GET: RequestHandler = async (event) => {
  ensureMongo();

  const collectionId = event.params.collectionId ?? 'default';
  const tournamentId = event.params.tournamentId;
  if (!tournamentId) {
    throw error(400, 'Tournament id is required.');
  }

  await ensureCollectionAccess(event, collectionId);

  const stageId = extractStageId(event.request);
  const existing = await getFirstRoundConfig(
    collectionId,
    tournamentId,
    stageId,
  );
  if (existing) {
    return json({ data: serializeResponse(existing) });
  }

  const tournament = await getTournament(collectionId, tournamentId);
  if (!tournament) {
    throw error(404, 'Tournament not found.');
  }

  const stage = resolveStageForFallback(tournament, stageId);
  if (!stage) {
    return json({ data: null });
  }

  const teams = teamsFromTournament(tournament);
  if (!teams.length) {
    return json({ data: null });
  }

  const generated = firstRoundFromTeams(teams, formatFromStage(stage.format));
  if (!generated.length) {
    return json({ data: null });
  }

  const stored = await saveFirstRoundConfig(
    collectionId,
    tournamentId,
    stage.stageId ?? null,
    generated,
    {
      source: 'auto',
      allowOverwrite: false,
    },
  );

  return json({ data: serializeResponse(stored) });
};

const parseMatchups = (input: unknown): FirstRoundMatchupInput | null => {
  if (!Array.isArray(input)) return null;
  const normalized: FirstRoundMatchupInput = [];
  for (const entry of input) {
    if (!entry || typeof entry !== 'object') return null;
    const candidate = entry as Record<string, unknown>;
    if (
      typeof candidate.matchId !== 'string' ||
      !candidate.matchId.trim().length
    )
      return null;
    const teamAId =
      typeof candidate.teamAId === 'string' || candidate.teamAId === null
        ? (candidate.teamAId as string | null)
        : undefined;
    const teamBId =
      typeof candidate.teamBId === 'string' || candidate.teamBId === null
        ? (candidate.teamBId as string | null)
        : undefined;
    normalized.push({
      matchId: candidate.matchId.trim(),
      teamAId,
      teamBId,
    });
  }
  return normalized;
};

type SeriesId = 'bo1' | 'bo3' | 'bo5';
const allowedSeries: SeriesId[] = ['bo1', 'bo3', 'bo5'];

const parseBestOfByRound = (
  input: unknown,
): Record<number, SeriesId> | null => {
  if (!input || typeof input !== 'object') return null;
  const normalized: Record<number, SeriesId> = {};
  let hasAny = false;
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    const round = Number(key);
    if (!Number.isFinite(round) || round <= 0) continue;
    if (typeof raw !== 'string') continue;
    const lower = raw.toLowerCase();
    if (!allowedSeries.includes(lower as SeriesId)) continue;
    normalized[round] = lower as SeriesId;
    hasAny = true;
  }
  return hasAny ? normalized : null;
};

export const POST: RequestHandler = async (event) => {
  ensureMongo();

  const collectionId = event.params.collectionId ?? 'default';
  const tournamentId = event.params.tournamentId;
  if (!tournamentId) {
    throw error(400, 'Tournament id is required.');
  }

  const tokenAuthorized = hasAdminToken(event);
  if (!tokenAuthorized) {
    const session = event.locals.session;
    if (!session) {
      throw error(401, 'Authentication required.');
    }
    const permissionUser = await getPermissionUserForSession(session);
    if (
      !permissionUser ||
      !canManageTournaments(permissionUser, collectionId)
    ) {
      throw error(403, 'Collection manager permissions are required.');
    }
  }

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    throw error(400, 'Request body must be valid JSON.');
  }

  if (!body || typeof body !== 'object') {
    throw error(400, 'Invalid payload.');
  }

  const payload = body as Record<string, unknown>;
  const matchups = parseMatchups(payload.matchups);
  if (!matchups?.length) {
    throw error(400, 'Matchups array is required.');
  }

  const stageId = extractStageId(
    event.request,
    normalizeStageId(payload.stageId as string | null),
  );
  const bestOfByRound = parseBestOfByRound(payload.bestOfByRound);

  const result = await saveFirstRoundConfig(
    collectionId,
    tournamentId,
    stageId,
    matchups,
    {
      source: 'manual',
      allowOverwrite: true,
      bestOfByRound,
    },
  );

  return json({ data: serializeResponse(result) });
};
