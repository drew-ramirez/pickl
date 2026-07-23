import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseCollectionPlayerImportRows } from '$lib/server/collection-players/importer';
import {
  listCollectionPlayers,
  upsertCollectionPlayer,
} from '$lib/server/mongo/collections/players-repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  resolveRiotProfileByRiotId,
  riotProfileApiConfigured,
} from '$lib/server/riot/profile-sync';
import { invalidateStatsCache } from '$lib/server/stats-aggregator';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  DEFAULT_RIOT_PLATFORM_ID,
  COLLECTION_PLAYER_PLATFORM_IDS,
  normalizeCollectionPlayerPlatformId,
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

  return session;
}

export const POST: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    return json(
      {
        error:
          'MongoDB is not configured. Set MONGODB_URI before importing players.',
      },
      { status: 503 },
    );
  }

  if (!riotProfileApiConfigured()) {
    return json(
      {
        error:
          'RIOT_API_KEY is not configured. Riot ID imports require a personal Riot API key.',
      },
      { status: 503 },
    );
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
  const rawText =
    typeof candidate?.rawText === 'string' ? candidate.rawText : null;
  const platformId = normalizeCollectionPlayerPlatformId(
    candidate?.platformId ??
      candidate?.defaultPlatformId ??
      DEFAULT_RIOT_PLATFORM_ID,
  );

  if (rawText === null) {
    return json({ error: 'rawText must be a string.' }, { status: 400 });
  }

  if (!platformId) {
    return json(
      {
        error: `platformId must be one of ${COLLECTION_PLAYER_PLATFORM_IDS.join(', ')}.`,
      },
      { status: 400 },
    );
  }

  const parsedRows = parseCollectionPlayerImportRows(rawText, platformId);
  const results = [];

  for (const row of parsedRows) {
    if (row.status !== 'ready') {
      results.push({
        status: row.status,
        input: row.input,
        riotId: row.riotId,
        platformId: row.platformId,
        error: row.error,
      });
      continue;
    }

    try {
      const profile = await resolveRiotProfileByRiotId({
        gameName: row.gameName,
        tagLine: row.tagLine,
        platformId: row.platformId,
      });

      if (!profile?.puuid) {
        results.push({
          status: 'error',
          input: row.input,
          riotId: row.riotId,
          platformId: row.platformId,
          error: 'Riot account was not found for this Riot ID.',
        });
        continue;
      }

      const { status } = await upsertCollectionPlayer({
        collectionId,
        puuid: profile.puuid,
        riotId: profile.riotId,
        gameName: profile.gameName,
        tagLine: profile.tagLine,
        platformId: profile.platformId,
        accountRegion: profile.accountRegion,
        profileIconId: profile.profileIconId,
        lastRank: profile.currentRankResolved ? profile.currentRank : undefined,
        importSource: {
          type: 'bulk-import',
          importedBy: session.userId,
          importedByName: session.username ?? null,
          input: row.input,
        },
      });

      results.push({
        status,
        input: row.input,
        riotId: profile.riotId,
        platformId: profile.platformId,
        puuid: profile.puuid,
      });
    } catch (err) {
      results.push({
        status: 'error',
        input: row.input,
        riotId: row.riotId,
        platformId: row.platformId,
        error: err instanceof Error ? err.message : 'Riot lookup failed.',
      });
    }
  }

  const players = await listCollectionPlayers(collectionId);
  invalidateStatsCache({ collectionId });

  return json({
    data: {
      results,
      players: players.map(serializeCollectionPlayer),
    },
  });
};
