import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { invalidateStatsCache } from '$lib/server/stats-aggregator';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { updateCollectionPlayerPreferences } from '$lib/server/mongo/collections/players-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  normalizeCollectionPlayerAliasName,
  normalizeCollectionPlayerRank,
  normalizeCollectionPlayerRole,
  serializeCollectionPlayer,
} from '$lib/types/collection-player';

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

function readRank(
  body: Record<string, unknown>,
  key: 'peakRank' | 'lastRank',
): string | null | undefined {
  if (!(key in body)) return undefined;
  if (body[key] === null) return null;
  const rank = normalizeCollectionPlayerRank(body[key]);
  if (!rank) throw new Error(`${key} must be a valid rank.`);
  return rank;
}

function readRole(
  body: Record<string, unknown>,
  key: 'primaryRole' | 'secondaryRole',
): ReturnType<typeof normalizeCollectionPlayerRole> | undefined {
  if (!(key in body)) return undefined;
  const role = normalizeCollectionPlayerRole(body[key]);
  if (!role) throw new Error(`${key} must be a valid role.`);
  return role;
}

function readDiscordUserId(
  body: Record<string, unknown>,
): string | null | undefined {
  if (!('discordUserId' in body)) return undefined;
  const value = body.discordUserId;
  if (value === null) return null;
  if (typeof value !== 'string')
    throw new Error('discordUserId must be a string or null.');
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

export const PATCH: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json({ error: 'MongoDB is not configured.' }, { status: 503 });
  }

  const collectionId = event.params.collectionId?.trim();
  const puuid = event.params.puuid?.trim();
  if (!collectionId || !puuid) {
    return json(
      { error: 'collectionId and puuid are required.' },
      { status: 400 },
    );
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
  let peakRank: string | null | undefined;
  let lastRank: string | null | undefined;
  let primaryRole: ReturnType<typeof normalizeCollectionPlayerRole> | undefined;
  let secondaryRole:
    | ReturnType<typeof normalizeCollectionPlayerRole>
    | undefined;
  let discordUserId: string | null | undefined;

  try {
    peakRank = readRank(candidate, 'peakRank');
    lastRank = readRank(candidate, 'lastRank');
    primaryRole = readRole(candidate, 'primaryRole');
    secondaryRole = readRole(candidate, 'secondaryRole');
    discordUserId = readDiscordUserId(candidate);
  } catch (err) {
    return json(
      {
        error:
          err instanceof Error ? err.message : 'Invalid preference payload.',
      },
      { status: 400 },
    );
  }

  const localAliasName =
    'localName' in candidate
      ? normalizeCollectionPlayerAliasName(candidate.localName)
      : undefined;

  const player = await updateCollectionPlayerPreferences({
    collectionId,
    puuid,
    peakRank,
    lastRank,
    primaryRole,
    secondaryRole,
    discordUserId,
    localAliasName,
    aliasSource: localAliasName ? 'manual-link' : undefined,
  });

  if (!player) {
    return json({ error: 'Collection player was not found.' }, { status: 404 });
  }

  invalidateStatsCache({ collectionId });

  return json({ data: { player: serializeCollectionPlayer(player) } });
};
