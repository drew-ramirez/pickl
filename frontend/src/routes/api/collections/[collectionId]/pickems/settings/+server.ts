import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getPickEmTemplate,
  upsertPickEmTemplate,
} from '$lib/server/mongo/pickems/repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import {
  canManagePickems,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import type { PickEmTemplateDocument } from '$lib/types/pickems';

export const POST: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json(
      { error: 'PickEms storage is not configured.' },
      { status: 503 },
    );
  }

  const collectionId = event.params.collectionId ?? 'default';
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManagePickems(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const payload = (body ?? {}) as Record<string, unknown>;
  const tournamentId =
    typeof payload.tournamentId === 'string' &&
    payload.tournamentId.trim().length
      ? payload.tournamentId.trim()
      : null;
  if (!tournamentId) {
    return json({ error: 'tournamentId is required.' }, { status: 400 });
  }

  let autoCloseAt: string | null = null;
  if (
    payload.autoCloseAt !== undefined &&
    payload.autoCloseAt !== null &&
    payload.autoCloseAt !== ''
  ) {
    if (typeof payload.autoCloseAt !== 'string') {
      return json(
        { error: 'autoCloseAt must be a string timestamp.' },
        { status: 400 },
      );
    }

    const parsed = new Date(payload.autoCloseAt);
    if (Number.isNaN(parsed.getTime())) {
      return json(
        { error: 'autoCloseAt must be a valid date string.' },
        { status: 400 },
      );
    }
    autoCloseAt = parsed.toISOString();
  }

  const existing = await getPickEmTemplate(collectionId, tournamentId);
  const base =
    existing ?? createDefaultPickemTemplate(collectionId, tournamentId);

  const updated: PickEmTemplateDocument = {
    ...base,
    autoCloseAt,
    updatedAt: new Date(),
  };

  const result = await upsertPickEmTemplate(updated);

  return json({ data: result });
};
