import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  listTournaments,
  upsertTournament,
  type UpsertTournamentPayload,
  type TournamentStageInput,
  type TournamentStageFormat,
  type TournamentTeamInput,
} from '$lib/server/mongo/tournaments/repository';
import {
  getUserCollectionPermission,
  getPermissionUserForSession,
  canManageTournaments,
  hasCollectionAccess,
} from '$lib/server/auth/collection-authorization';
import { hasAdminToken } from '$lib/server/auth/admin-token';
import { logAdminAction } from '$lib/server/admin-logger';

const cacheHeaders = {
  'cache-control': 'public, s-maxage=180, stale-while-revalidate=86400',
};

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!hasMongoConfiguration()) {
    return json({ data: [] });
  }

  const collectionId = params.collectionId ?? 'default';
  const session = locals.session;

  if (session) {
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
  }

  const tournaments = await listTournaments(collectionId);

  return json({ data: tournaments }, { headers: cacheHeaders });
};

const sanitizeText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^a-zA-Z0-9\s\-'&_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return trimmed.length ? trimmed : null;
};

const sanitizePayload = (input: unknown): UpsertTournamentPayload | null => {
  if (!input || typeof input !== 'object') return null;
  const candidate = input as Record<string, unknown>;

  const name = sanitizeText(candidate.name);
  if (!name) return null;

  const tournamentId =
    typeof candidate.tournamentId === 'string' &&
    candidate.tournamentId.trim().length
      ? candidate.tournamentId.trim()
      : undefined;
  const description = sanitizeText(candidate.description);
  const slug = sanitizeText(candidate.slug) ?? undefined;

  let stages: UpsertTournamentPayload['stages'];
  if (Array.isArray(candidate.stages)) {
    const allowedFormats: TournamentStageFormat[] = [
      'swiss',
      'single-elim',
      'double-elim',
      'round-robin',
      'custom',
      'pickup',
      'pickup-season',
    ];

    const normalizedStages: TournamentStageInput[] = [];

    for (const rawStage of candidate.stages) {
      if (!rawStage || typeof rawStage !== 'object') return null;
      const stageCandidate = rawStage as Record<string, unknown>;
      const stageName = sanitizeText(stageCandidate.name);
      if (!stageName) return null;

      const stagePayload: TournamentStageInput = { name: stageName };

      if (
        typeof stageCandidate.stageId === 'string' &&
        stageCandidate.stageId.trim().length
      ) {
        stagePayload.stageId = stageCandidate.stageId.trim();
      }

      if (typeof stageCandidate.format === 'string') {
        const normalizedFormat = stageCandidate.format.trim().toLowerCase();
        if (
          allowedFormats.includes(normalizedFormat as TournamentStageFormat)
        ) {
          stagePayload.format = normalizedFormat as TournamentStageFormat;
        }
      }

      if (typeof stageCandidate.order === 'number') {
        stagePayload.order = stageCandidate.order;
      }

      if (
        typeof stageCandidate.description === 'string' &&
        stageCandidate.description.trim().length
      ) {
        stagePayload.description = stageCandidate.description.trim();
      }

      normalizedStages.push(stagePayload);
    }

    if (normalizedStages.length) {
      stages = normalizedStages;
    }
  }

  let teams: TournamentTeamInput[] | undefined;
  if (Array.isArray(candidate.teams)) {
    const normalizedTeams: TournamentTeamInput[] = [];

    for (const rawTeam of candidate.teams) {
      if (!rawTeam || typeof rawTeam !== 'object') return null;
      const teamCandidate = rawTeam as Record<string, unknown>;
      const teamId =
        typeof teamCandidate.id === 'string' && teamCandidate.id.trim().length
          ? teamCandidate.id.trim()
          : null;
      const teamName = sanitizeText(teamCandidate.name);
      if (!teamId || !teamName) return null;

      const players: TournamentTeamInput['players'] = [];
      if (Array.isArray(teamCandidate.players)) {
        for (const rawPlayer of teamCandidate.players) {
          if (!rawPlayer || typeof rawPlayer !== 'object') continue;
          const playerCandidate = rawPlayer as Record<string, unknown>;
          const role =
            typeof playerCandidate.role === 'string' &&
            playerCandidate.role.trim().length
              ? playerCandidate.role.trim()
              : null;
          if (!role) continue;
          const riotId =
            typeof playerCandidate.riotId === 'string' &&
            playerCandidate.riotId.trim().length
              ? playerCandidate.riotId.trim()
              : null;
          const twitchUsername =
            typeof playerCandidate.twitchUsername === 'string' &&
            playerCandidate.twitchUsername.trim().length
              ? playerCandidate.twitchUsername.trim()
              : null;
          const puuid =
            typeof playerCandidate.puuid === 'string' &&
            playerCandidate.puuid.trim().length
              ? playerCandidate.puuid.trim()
              : null;
          const summonerName =
            typeof playerCandidate.summonerName === 'string' &&
            playerCandidate.summonerName.trim().length
              ? playerCandidate.summonerName.trim()
              : null;
          const tagLine =
            typeof playerCandidate.tagLine === 'string' &&
            playerCandidate.tagLine.trim().length
              ? playerCandidate.tagLine.trim()
              : null;
          const profileIconId =
            typeof playerCandidate.profileIconId === 'number' &&
            Number.isFinite(playerCandidate.profileIconId)
              ? Math.max(0, Math.trunc(playerCandidate.profileIconId))
              : null;

          players.push({
            role,
            riotId,
            twitchUsername,
            puuid,
            summonerName,
            tagLine,
            profileIconId,
          });
        }
      }

      normalizedTeams.push({
        id: teamId,
        name: teamName,
        players,
      });
    }

    if (normalizedTeams.length) {
      teams = normalizedTeams;
    }
  }

  return {
    name,
    tournamentId,
    description,
    slug,
    stages,
    teams,
  };
};

export const POST: RequestHandler = async (event) => {
  const tokenAuthorized = hasAdminToken(event);
  const collectionId = event.params.collectionId ?? 'default';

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

  if (!hasMongoConfiguration()) {
    return json(
      {
        error:
          'MongoDB is not configured. Set MONGODB_URI before creating tournaments.',
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const payload = sanitizePayload(body);
  if (!payload) {
    return json(
      {
        error:
          'Invalid payload. Expected { name: string, tournamentId?: string, stages?: Array<{ name: string, stageId?: string }>' +
          ', description?, slug? }',
      },
      { status: 400 },
    );
  }

  const result = await upsertTournament(collectionId, payload);

  void logAdminAction({
    action: 'start_tournament',
    actorId: tokenAuthorized
      ? 'token'
      : (event.locals.session?.userId ?? 'unknown'),
    actorName: tokenAuthorized
      ? 'admin-token'
      : (event.locals.session?.username ?? null),
    collectionId,
    resourceType: 'tournament',
    resourceId:
      result?.tournamentId ??
      payload.tournamentId ??
      payload.slug ??
      payload.name,
    meta: {
      name: payload.name,
      stageCount: payload.stages?.length ?? 0,
      teamCount: payload.teams?.length ?? 0,
      summary: `Tournament "${payload.name}" · stages:${payload.stages?.length ?? 0} · teams:${payload.teams?.length ?? 0}`,
    },
  }).catch((err) =>
    console.error('[admin-log] failed to log tournament create/update', err),
  );

  return json({ data: result }, { status: 201 });
};
