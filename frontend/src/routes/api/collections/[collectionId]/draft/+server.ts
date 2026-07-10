import { env } from '$env/dynamic/private';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getDraftBoard,
  upsertDraftBoard,
  type DraftBoardPayload,
  type DraftTeamDocument,
} from '$lib/server/mongo/draft/board-repository';
import {
  getUserCollectionPermission,
  getPermissionUserForSession,
  canManageTournaments,
  hasCollectionAccess as userHasCollectionAccess,
} from '$lib/server/auth/collection-authorization';

import { publishDraft } from '$lib/server/draft-sync';

const ensureMongo = () => {
  if (!hasMongoConfiguration()) {
    throw error(
      503,
      'MongoDB is not configured. Set MONGODB_URI to enable this endpoint.',
    );
  }
};

const hasAdminApiToken = (event: Parameters<RequestHandler>[0]): boolean => {
  const expected = env.ADMIN_API_TOKEN;
  if (!expected) return false;

  const headerToken = event.request.headers.get('x-admin-token');
  if (headerToken && headerToken === expected) {
    return true;
  }

  const authorization = event.request.headers.get('authorization');
  if (!authorization) return false;

  const [scheme, value] = authorization.split(/\s+/);
  if (!scheme || !value) return false;

  return scheme.toLowerCase() === 'bearer' && value === expected;
};

const sanitizeSlots = (
  value: unknown,
): Record<string, string | null> | null => {
  if (!value || typeof value !== 'object') return null;
  const entries: Array<[string, string | null]> = [];

  for (const [key, slotValue] of Object.entries(value)) {
    if (slotValue === null) {
      entries.push([key, null]);
      continue;
    }

    if (typeof slotValue === 'string') {
      entries.push([key, slotValue]);
      continue;
    }

    return null;
  }

  return Object.fromEntries(entries);
};

const sanitizeTeam = (value: unknown): DraftTeamDocument | null => {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  const id =
    typeof candidate.id === 'string' && candidate.id.trim().length
      ? candidate.id
      : null;
  const name =
    typeof candidate.name === 'string' && candidate.name.trim().length
      ? candidate.name
      : null;
  const slots = sanitizeSlots(candidate.slots ?? {});

  if (!id || !name || !slots) return null;

  return { id, name, slots };
};

const sanitizeSettings = (value: unknown) => {
  if (!value || typeof value !== 'object') return undefined;

  const candidate = value as Record<string, unknown>;

  const settings: Record<string, string> = {};

  if (typeof candidate.searchTerm === 'string')
    settings.searchTerm = candidate.searchTerm;
  if (typeof candidate.roleFilter === 'string')
    settings.roleFilter = candidate.roleFilter;
  if (typeof candidate.typeFilter === 'string')
    settings.typeFilter = candidate.typeFilter;

  return Object.keys(settings).length ? settings : undefined;
};

const sanitizePayload = (value: unknown): DraftBoardPayload | null => {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;

  if (!Array.isArray(candidate.teams)) return null;
  const teams: DraftTeamDocument[] = [];

  for (const item of candidate.teams) {
    const team = sanitizeTeam(item);
    if (!team) return null;
    teams.push(team);
  }

  const tournamentId =
    typeof candidate.tournamentId === 'string' &&
    candidate.tournamentId.trim().length
      ? candidate.tournamentId.trim()
      : undefined;
  const tournamentStageId =
    typeof candidate.tournamentStageId === 'string' &&
    candidate.tournamentStageId.trim().length
      ? candidate.tournamentStageId.trim()
      : undefined;

  return {
    teams,
    settings: sanitizeSettings(candidate.settings),
    tournamentId,
    tournamentStageId,
  };
};

export const GET: RequestHandler = async ({ params, locals }) => {
  ensureMongo();

  const collectionId = params.collectionId ?? 'default';
  const session = locals.session;

  if (session) {
    const permissionUser = await getPermissionUserForSession(session);
    const hasCollectionAccess =
      Boolean(
        permissionUser && userHasCollectionAccess(permissionUser, collectionId),
      ) ||
      Boolean(
        permissionUser &&
          getUserCollectionPermission(permissionUser, collectionId),
      );

    if (!hasCollectionAccess) {
      throw error(403, 'You do not have access to this collection.');
    }
  }

  const doc = await getDraftBoard(collectionId);

  if (!doc) {
    return json({ data: null });
  }

  return json({
    data: {
      teams: doc.teams,
      settings: doc.settings ?? null,
      tournamentId: doc.tournamentId ?? null,
      tournamentStageId: doc.tournamentStageId ?? null,
      updatedAt: doc.updatedAt ?? null,
    },
  });
};

export const PUT: RequestHandler = async (event) => {
  ensureMongo();

  const collectionId = event.params.collectionId ?? 'default';
  const tokenAuthorized = hasAdminApiToken(event);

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
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const payload = sanitizePayload(body);
  if (!payload) {
    return json(
      {
        error:
          'Invalid draft payload. Expected { teams: Array<{ id, name, slots }>, settings?: { ... } }',
      },
      { status: 400 },
    );
  }

  const shouldBroadcast =
    event.request.headers.get('x-draft-broadcast') === '1' ||
    (typeof body === 'object' && (body as any).broadcast === true);

  await upsertDraftBoard(collectionId, payload);

  if (shouldBroadcast) {
    publishDraft(collectionId, {
      type: 'draft-updated',
      teams: payload.teams,
      settings: payload.settings ?? null,
      tournamentId: payload.tournamentId ?? null,
      tournamentStageId: payload.tournamentStageId ?? null,
    });
  }

  return json({ ok: true });
};

export const POST: RequestHandler = async (event) => {
  const collectionId = event.params.collectionId ?? 'default';

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  // client sends { teams: current }
  const candidate = body as Record<string, unknown>;
  if (!Array.isArray(candidate.teams)) {
    return json(
      { error: 'Invalid payload, expected { teams: [...] }' },
      { status: 400 },
    );
  }

  // just fan it out
  publishDraft(collectionId, {
    type: 'draft-updated',
    teams: candidate.teams,
  });

  return json({ ok: true });
};
