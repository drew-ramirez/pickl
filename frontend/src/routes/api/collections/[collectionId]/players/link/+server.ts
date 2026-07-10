import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseRiotIdForImport } from '$lib/server/collection-players/importer';
import { invalidateStatsCache } from '$lib/server/stats-aggregator';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { upsertCollectionPlayer } from '$lib/server/mongo/collections/players-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  DEFAULT_RIOT_PLATFORM_ID,
  COLLECTION_PLAYER_PLATFORM_IDS,
  normalizeCollectionPlayerAliasName,
  normalizeCollectionPlayerPlatformId,
  normalizeCollectionPlayerRank,
  normalizeCollectionPlayerRole,
  serializeCollectionPlayer,
} from '$lib/types/collection-player';
import {
  resolveRiotProfileByRiotId,
  riotProfileApiConfigured,
} from '$lib/server/riot/profile-sync';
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

  return session;
}

function optionalDiscordUserId(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

export const POST: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json({ error: 'MongoDB is not configured.' }, { status: 503 });
  }

  if (!riotProfileApiConfigured()) {
    return json({ error: 'RIOT_API_KEY is not configured.' }, { status: 503 });
  }

  const collectionId = event.params.collectionId?.trim();
  if (!collectionId) {
    return json({ error: 'collectionId is required.' }, { status: 400 });
  }

  const session = await requireManager(event, collectionId);

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const candidate =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const riotIdInput =
    typeof candidate?.riotId === 'string' ? candidate.riotId : '';
  const parsedRiotId = parseRiotIdForImport(riotIdInput);
  if (!parsedRiotId) {
    return json(
      { error: 'riotId must be in the format Game Name#TAG.' },
      { status: 400 },
    );
  }

  const platformId = normalizeCollectionPlayerPlatformId(
    candidate?.platformId ?? DEFAULT_RIOT_PLATFORM_ID,
  );
  if (!platformId) {
    return json(
      {
        error: `platformId must be one of ${COLLECTION_PLAYER_PLATFORM_IDS.join(', ')}.`,
      },
      { status: 400 },
    );
  }

  const localAliasName = normalizeCollectionPlayerAliasName(
    candidate?.localName,
  );
  const discordUserId = optionalDiscordUserId(candidate?.discordUserId);
  const peakRank =
    candidate && 'peakRank' in candidate
      ? (normalizeCollectionPlayerRank(candidate.peakRank) ?? 'Unranked')
      : undefined;
  const lastRank =
    candidate && 'lastRank' in candidate
      ? normalizeCollectionPlayerRank(candidate.lastRank)
      : undefined;
  const primaryRole =
    candidate && 'primaryRole' in candidate
      ? (normalizeCollectionPlayerRole(candidate.primaryRole) ?? 'N/A')
      : undefined;
  const secondaryRole =
    candidate && 'secondaryRole' in candidate
      ? (normalizeCollectionPlayerRole(candidate.secondaryRole) ?? 'N/A')
      : undefined;

  const profile = await resolveRiotProfileByRiotId({
    gameName: parsedRiotId.gameName,
    tagLine: parsedRiotId.tagLine,
    platformId,
  });

  if (!profile?.puuid) {
    return json(
      { error: 'Riot account was not found for this Riot ID.' },
      { status: 404 },
    );
  }

  const result = await upsertCollectionPlayer({
    collectionId,
    puuid: profile.puuid,
    riotId: profile.riotId,
    gameName: profile.gameName,
    tagLine: profile.tagLine,
    platformId: profile.platformId,
    accountRegion: profile.accountRegion,
    profileIconId: profile.profileIconId,
    localAliasName: localAliasName || undefined,
    discordUserId,
    peakRank,
    lastRank,
    primaryRole: primaryRole as Role | undefined,
    secondaryRole: secondaryRole as Role | undefined,
    aliasSource: 'manual-link',
    importSource: {
      type: 'manual-link',
      importedBy: session.userId,
      importedByName: session.username ?? null,
      input: localAliasName || parsedRiotId.riotId,
    },
  });

  invalidateStatsCache({ collectionId });

  return json({
    data: {
      status: result.status,
      player: serializeCollectionPlayer(result.player),
    },
  });
};
