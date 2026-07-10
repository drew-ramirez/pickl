import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  collectionPersonPreferenceKey,
  serializeCollectionPersonPreference,
  updateCollectionPersonPreference,
} from '$lib/server/mongo/collections/person-preferences-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  normalizeCollectionPlayerAliasName,
  normalizeCollectionPlayerRank,
  normalizeCollectionPlayerRole,
} from '$lib/types/collection-player';
import type { Role } from '$lib/types/player';

async function requireManager(
  event: Parameters<RequestHandler>[0],
  collectionId: string,
) {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
}

function readRank(body: Record<string, unknown>): string | null | undefined {
  if (!('peakRank' in body)) return undefined;
  if (body.peakRank === null) return null;
  const rank = normalizeCollectionPlayerRank(body.peakRank);
  if (!rank) throw new Error('peakRank must be a valid rank.');
  return rank;
}

function readRole(
  body: Record<string, unknown>,
  key: 'primaryRole' | 'secondaryRole',
): Role | null | undefined {
  if (!(key in body)) return undefined;
  if (body[key] === null) return null;
  const role = normalizeCollectionPlayerRole(body[key]);
  if (!role) throw new Error(`${key} must be a valid role.`);
  return role;
}

export const PATCH: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json({ error: 'MongoDB is not configured.' }, { status: 503 });
  }

  const collectionId = event.params.collectionId?.trim();
  if (!collectionId) {
    return json({ error: 'collectionId is required.' }, { status: 400 });
  }

  await requireManager(event, collectionId);

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return json({ error: 'Request body must be an object.' }, { status: 400 });
  }

  const candidate = body as Record<string, unknown>;
  const subjectKey = collectionPersonPreferenceKey(candidate.subjectKey);
  const displayName = normalizeCollectionPlayerAliasName(candidate.displayName);
  if (!subjectKey) {
    return json({ error: 'subjectKey is required.' }, { status: 400 });
  }

  let peakRank: string | null | undefined;
  let primaryRole: Role | null | undefined;
  let secondaryRole: Role | null | undefined;
  try {
    peakRank = readRank(candidate);
    primaryRole = readRole(candidate, 'primaryRole');
    secondaryRole = readRole(candidate, 'secondaryRole');
  } catch (err) {
    return json(
      {
        error:
          err instanceof Error ? err.message : 'Invalid preference payload.',
      },
      { status: 400 },
    );
  }

  const preference = await updateCollectionPersonPreference({
    collectionId,
    subjectKey,
    displayName,
    peakRank,
    primaryRole,
    secondaryRole,
  });

  if (!preference) {
    return json(
      { error: 'Preference subject was not found.' },
      { status: 404 },
    );
  }

  return json({
    data: {
      preference: serializeCollectionPersonPreference(preference),
    },
  });
};
