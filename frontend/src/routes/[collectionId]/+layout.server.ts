import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import {
  getCollectionById,
  upsertCollection,
} from '$lib/server/mongo/collections/repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listTournaments } from '$lib/server/mongo/tournaments/repository';
import { loadCollectionAssets } from '$lib/server/collection-assets';
import {
  canManageCollectionMembers,
  canManageMatches,
  canManagePickems,
  canManageTournaments,
  canViewCollectionAdminLogs,
  getPermissionUserForSession,
  getUserCollectionRole,
  hasCollectionAccess as userHasCollectionAccess,
  isUserCollectionAdmin,
} from '$lib/server/auth/collection-authorization';
import { redisAvailable, redisMGet, redisSet } from '$lib/server/redis';
import {
  createVersionedRedisKey,
  getCacheDomainVersion,
  logCacheMetric,
} from '$lib/server/cache';
import { withPerfSpan } from '$lib/server/perf';

const FALLBACK_NAME = 'Demo Collection';
const COLLECTION_TTL_SECONDS = 30 * 60;
const TOURNAMENTS_TTL_SECONDS = 15 * 60;

export const load: LayoutServerLoad = async (event) =>
  withPerfSpan('route.collection.layout', () => loadCollectionLayout(event), {
    collectionId: event.params.collectionId ?? 'default',
  });

function createFallbackCollection(collectionId: string) {
  return {
    collectionId,
    name: collectionId === 'default' ? FALLBACK_NAME : collectionId,
    collectionTheme: null,
  };
}

async function loadCollectionLayout({
  params,
  locals,
}: Parameters<LayoutServerLoad>[0]) {
  const collectionId = params.collectionId ?? 'default';
  const session = locals.session;
  const permissionUser =
    session && hasMongoConfiguration()
      ? await getPermissionUserForSession(session)
      : session;
  const hasCollectionAccess = permissionUser
    ? userHasCollectionAccess(permissionUser, collectionId)
    : false;
  const isCollectionAdmin = permissionUser
    ? isUserCollectionAdmin(permissionUser, collectionId)
    : false;
  const collectionRole = permissionUser
    ? getUserCollectionRole(permissionUser, collectionId)
    : null;
  const capabilities = permissionUser
    ? {
        canManageMatches: canManageMatches(permissionUser, collectionId),
        canManageTournaments: canManageTournaments(
          permissionUser,
          collectionId,
        ),
        canManagePickems: canManagePickems(permissionUser, collectionId),
        canManageCollectionMembers: canManageCollectionMembers(
          permissionUser,
          collectionId,
        ),
        canViewAdminLogs: canViewCollectionAdminLogs(
          permissionUser,
          collectionId,
        ),
      }
    : {
        canManageMatches: false,
        canManageTournaments: false,
        canManagePickems: false,
        canManageCollectionMembers: false,
        canViewAdminLogs: false,
      };
  const viewer = session
    ? {
        id: session.userId,
        username: session.username,
        globalName: session.globalName ?? null,
        email: session.email ?? null,
        avatar: session.avatar ?? null,
        collections: session.collections,
        discriminator: session.discriminator ?? null,
        isCollectionAdmin,
        collectionRole,
        capabilities,
      }
    : null;

  const assets = await loadCollectionAssets(collectionId);
  const cacheVersion = await getCacheDomainVersion('collection', [
    collectionId,
  ]);
  const metaKey = createVersionedRedisKey(
    'collection',
    cacheVersion,
    'meta',
    collectionId,
  );
  const tournamentsKey = createVersionedRedisKey(
    'collection',
    cacheVersion,
    'tournaments',
    collectionId,
  );

  if (!hasMongoConfiguration()) {
    return {
      collection: createFallbackCollection(collectionId),
      tournaments: [],
      viewer,
      hasCollectionAccess,
      isCollectionAdmin,
      assets,
    };
  }

  if (redisAvailable) {
    const [cachedCollection, cachedTournaments] = (await redisMGet<
      [
        Awaited<ReturnType<typeof getCollectionById>> | null,
        Awaited<ReturnType<typeof listTournaments>> | null,
      ]
    >([metaKey, tournamentsKey])) ?? [null, null];

    if (cachedCollection && cachedTournaments) {
      logCacheMetric('collection', 'hit', metaKey);
      logCacheMetric('collection', 'hit', tournamentsKey);
      return {
        collection: cachedCollection,
        tournaments: cachedTournaments,
        viewer,
        hasCollectionAccess,
        isCollectionAdmin,
        assets,
      };
    }
    logCacheMetric('collection', 'miss', metaKey);
    logCacheMetric('collection', 'miss', tournamentsKey);
  }

  let existing: Awaited<ReturnType<typeof getCollectionById>> | null = null;
  try {
    existing = await getCollectionById(collectionId);
  } catch (error) {
    console.warn(
      '[collections] Failed to load collection metadata from MongoDB',
      {
        collectionId,
        error,
      },
    );
    return {
      collection: createFallbackCollection(collectionId),
      tournaments: [],
      viewer,
      hasCollectionAccess,
      isCollectionAdmin,
      assets,
    };
  }

  if (existing) {
    let tournaments: Awaited<ReturnType<typeof listTournaments>> = [];
    try {
      tournaments = await listTournaments(collectionId);
    } catch (error) {
      console.warn('[collections] Failed to load tournaments from MongoDB', {
        collectionId,
        error,
      });
    }

    if (redisAvailable) {
      void redisSet(metaKey, existing, {
        ttlSeconds: COLLECTION_TTL_SECONDS,
      }).catch((err) =>
        console.warn('[collections] Failed to cache collection meta', err),
      );
      void redisSet(tournamentsKey, tournaments, {
        ttlSeconds: TOURNAMENTS_TTL_SECONDS,
      }).catch((err) =>
        console.warn('[collections] Failed to cache tournaments', err),
      );
      logCacheMetric('collection', 'set', metaKey, {
        ttlSeconds: COLLECTION_TTL_SECONDS,
      });
      logCacheMetric('collection', 'set', tournamentsKey, {
        ttlSeconds: TOURNAMENTS_TTL_SECONDS,
      });
    }

    return {
      collection: existing,
      tournaments,
      viewer,
      hasCollectionAccess,
      isCollectionAdmin,
      assets,
    };
  }

  if (collectionId === 'default') {
    // Auto-provision a default collection the first time it is accessed.
    let created: Awaited<ReturnType<typeof upsertCollection>>;
    let tournaments: Awaited<ReturnType<typeof listTournaments>> = [];
    try {
      created = await upsertCollection({
        collectionId: 'default',
        name: FALLBACK_NAME,
      });
      tournaments = await listTournaments('default');
    } catch (error) {
      console.warn(
        '[collections] Failed to provision default collection in MongoDB',
        error,
      );
      return {
        collection: createFallbackCollection(collectionId),
        tournaments,
        viewer,
        hasCollectionAccess,
        isCollectionAdmin,
        assets,
      };
    }

    if (redisAvailable) {
      void redisSet(metaKey, created, {
        ttlSeconds: COLLECTION_TTL_SECONDS,
      }).catch((err) =>
        console.warn(
          '[collections] Failed to cache default collection meta',
          err,
        ),
      );
      void redisSet(tournamentsKey, tournaments, {
        ttlSeconds: TOURNAMENTS_TTL_SECONDS,
      }).catch((err) =>
        console.warn('[collections] Failed to cache default tournaments', err),
      );
      logCacheMetric('collection', 'set', metaKey, {
        ttlSeconds: COLLECTION_TTL_SECONDS,
      });
      logCacheMetric('collection', 'set', tournamentsKey, {
        ttlSeconds: TOURNAMENTS_TTL_SECONDS,
      });
    }

    return {
      collection: created,
      tournaments,
      viewer,
      hasCollectionAccess,
      isCollectionAdmin,
      assets,
    };
  }

  throw error(404, `Collection "${collectionId}" not found.`);
}
