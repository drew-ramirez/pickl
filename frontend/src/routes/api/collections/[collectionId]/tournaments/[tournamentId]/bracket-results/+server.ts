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
  getBracketResults,
  saveBracketResults,
  type BracketResultInput,
  type BracketResultSummary,
} from '$lib/server/mongo/brackets/results-repository';
import { logAdminAction } from '$lib/server/admin-logger';
import {
  getFirstRoundConfig,
  buildMatchIdTeamMap,
} from '$lib/server/mongo/brackets/config-repository';
import { getTournament } from '$lib/server/mongo/tournaments/repository';

const ensureMongo = () => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }
};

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

const serializeSummary = (summary: BracketResultSummary | null) =>
  summary
    ? {
        collectionId: summary.collectionId,
        tournamentId: summary.tournamentId,
        stageId: summary.stageId,
        updatedAt: summary.updatedAt?.toISOString?.() ?? null,
        matches: summary.matches ?? [],
      }
    : { matches: [] };

// now preserves teamAName / teamBName from the client payload
const parseMatches = (input: unknown): BracketResultInput | null => {
  if (!Array.isArray(input)) return null;

  const normalized: BracketResultInput = [];

  for (const entry of input) {
    if (!entry || typeof entry !== 'object') return null;

    const candidate = entry as Record<string, unknown>;

    if (
      typeof candidate.matchId !== 'string' ||
      !candidate.matchId.trim().length
    )
      return null;

    const a =
      typeof candidate.a === 'number'
        ? candidate.a
        : typeof candidate.scoreA === 'number'
          ? (candidate.scoreA as number)
          : 0;

    const b =
      typeof candidate.b === 'number'
        ? candidate.b
        : typeof candidate.scoreB === 'number'
          ? (candidate.scoreB as number)
          : 0;

    const teamAName =
      typeof candidate.teamAName === 'string' &&
      candidate.teamAName.trim().length
        ? candidate.teamAName.trim()
        : null;

    const teamBName =
      typeof candidate.teamBName === 'string' &&
      candidate.teamBName.trim().length
        ? candidate.teamBName.trim()
        : null;

    normalized.push({
      matchId: candidate.matchId.trim(),
      a,
      b,
      ...(teamAName ? { teamAName } : {}),
      ...(teamBName ? { teamBName } : {}),
    });
  }

  return normalized;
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
  const summary = await getBracketResults(collectionId, tournamentId, stageId);
  return json({ data: serializeSummary(summary) });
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
  const matches = parseMatches(payload.matches);
  if (!matches) {
    throw error(400, 'Matches array is required.');
  }

  const stageId =
    extractStageId(
      event.request,
      normalizeStageId(payload.stageId as string | null),
    ) ?? null;

  const existing = await getBracketResults(collectionId, tournamentId, stageId);
  const existingById: Record<
    string,
    {
      matchId: string;
      a: number;
      b: number;
      teamAName?: string;
      teamBName?: string;
    }
  > = {};

  if (existing?.matches) {
    for (const m of existing.matches) {
      if (!m?.matchId) continue;

      existingById[m.matchId] = {
        matchId: m.matchId,
        a: Number((m as any).a ?? 0),
        b: Number((m as any).b ?? 0),
        teamAName: (m as any).teamAName,
        teamBName: (m as any).teamBName,
      };
    }
  }

  let summary = existing ?? null;
  let matchSummary = '';

  try {
    // team names from bracket config and tournament seed data
    const [config, tournament] = await Promise.all([
      getFirstRoundConfig(collectionId, tournamentId, stageId),
      getTournament(collectionId, tournamentId),
    ]);

    const map = buildMatchIdTeamMap(config);

    const seedsById =
      (tournament as any)?.seeds &&
      typeof (tournament as any).seeds === 'object'
        ? ((tournament as any).seeds as Record<string, any>)
        : {};

    const nameFor = (teamId: string | null | undefined) => {
      if (!teamId) return null;

      const seed = seedsById[teamId];

      if (seed && typeof seed === 'object') {
        return (
          (seed as any).displayName ||
          (seed as any).shortName ||
          (seed as any).name ||
          teamId
        );
      }

      return teamId;
    };

    // only treat a match as "changed" when scores changed;
    // name-only changes aren't really a thing here
    const changed = matches.filter((m) => {
      const prev = existingById[m.matchId];
      if (!prev) return true;
      return Number(m.a) !== prev.a || Number(m.b) !== prev.b;
    });

    const updatedOrAll = changed.length ? changed : matches;

    const annotated = updatedOrAll.map((m) => {
      const entry = map[m.matchId] ?? {};
      const prior = existingById[m.matchId] ?? {};

      const incomingA =
        typeof (m as any).teamAName === 'string' &&
        (m as any).teamAName.trim().length
          ? (m as any).teamAName.trim()
          : null;

      const incomingB =
        typeof (m as any).teamBName === 'string' &&
        (m as any).teamBName.trim().length
          ? (m as any).teamBName.trim()
          : null;

      const priorA =
        typeof prior.teamAName === 'string' && prior.teamAName.trim().length
          ? prior.teamAName.trim()
          : null;

      const priorB =
        typeof prior.teamBName === 'string' && prior.teamBName.trim().length
          ? prior.teamBName.trim()
          : null;

      const configA =
        'teamAId' in entry ? nameFor((entry as any).teamAId) : null;
      const configB =
        'teamBId' in entry ? nameFor((entry as any).teamBId) : null;

      // priority: incoming (client) -> prior stored -> config/seeds
      const candidateA = incomingA ?? priorA ?? configA ?? null;
      const candidateB = incomingB ?? priorB ?? configB ?? null;

      // never overwrite with "Team A/B" or "TBD" if we had a real prior name
      const aName =
        candidateA && candidateA !== 'Team A' && candidateA !== 'TBD'
          ? candidateA
          : (priorA ?? undefined);

      const bName =
        candidateB && candidateB !== 'Team B' && candidateB !== 'TBD'
          ? candidateB
          : (priorB ?? undefined);

      return {
        ...m,
        ...(aName ? { teamAName: aName } : {}),
        ...(bName ? { teamBName: bName } : {}),
      };
    });

    // build human-readable log snippet
    const snippets: string[] = [];

    annotated.slice(0, 3).forEach((m) => {
      snippets.push(
        `${m.teamAName ?? 'Team A'} vs ${m.teamBName ?? 'Team B'} ${m.a}:${m.b}`,
      );
    });

    const baseCount = updatedOrAll.length;
    if (baseCount > 3) {
      snippets.push(`+${baseCount - 3} more`);
    }

    matchSummary = snippets.join(' · ');

    // merge existing unchanged matches + updated ones, preserving names
    const updatedMap: Record<string, (typeof annotated)[number]> = {};
    annotated.forEach((m) => {
      updatedMap[m.matchId] = m;
    });

    const merged: BracketResultInput = [
      // keep existing matches that weren't updated this POST
      ...Object.values(existingById)
        .filter((m) => !updatedMap[m.matchId])
        .map((m) => ({
          matchId: m.matchId,
          a: m.a,
          b: m.b,
          ...(m.teamAName ? { teamAName: m.teamAName } : {}),
          ...(m.teamBName ? { teamBName: m.teamBName } : {}),
        })),
      // plus annotated updates (scores + best-effort names)
      ...annotated.map((m) => ({
        matchId: m.matchId,
        a: m.a,
        b: m.b,
        ...(m.teamAName ? { teamAName: m.teamAName } : {}),
        ...(m.teamBName ? { teamBName: m.teamBName } : {}),
      })),
    ];

    summary = await saveBracketResults(
      collectionId,
      tournamentId,
      stageId,
      merged,
    );
  } catch (err) {
    console.warn('[admin-log] bracket summary enrichment failed', err);
    // fallback save without enrichment; names from client still survive
    // via parseMatches + normalizeMatches
    summary = await saveBracketResults(
      collectionId,
      tournamentId,
      stageId,
      matches,
    );
  }

  void logAdminAction({
    action: 'update_bracket',
    actorId: tokenAuthorized
      ? 'token'
      : (event.locals.session?.userId ?? 'unknown'),
    actorName: tokenAuthorized
      ? 'admin-token'
      : (event.locals.session?.username ?? null),
    collectionId,
    resourceType: 'bracket',
    resourceId: tournamentId,
    meta: {
      tournamentId,
      stageId,
      matchCount: matches.length,
      summary:
        matchSummary ||
        `Updated bracket ${tournamentId}${stageId ? ` (${stageId})` : ''}`,
    },
  }).catch((err) =>
    console.error('[admin-log] failed to log bracket update', err),
  );

  return json({ data: serializeSummary(summary) });
};
