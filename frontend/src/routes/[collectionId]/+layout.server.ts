import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getCollectionById, upsertCollection } from '$lib/server/mongo/collections-repository';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listTournaments } from '$lib/server/mongo/tournaments-repository';
import { loadCollectionAssets } from '$lib/server/collection-assets';
import { isUserCollectionAdmin } from '$lib/server/mongo/users-repository';
import { logCache, redisAvailable, redisGet, redisKey, redisSet } from '$lib/server/redis';

const FALLBACK_NAME = 'Default Collection';
const COLLECTION_TTL_SECONDS = 30 * 60;
const TOURNAMENTS_TTL_SECONDS = 15 * 60;

export const load: LayoutServerLoad = async ({ params, locals }) => {
	const collectionId = params.collectionId ?? 'default';
	const session = locals.session;
	const hasCollectionAccess = session?.collections?.includes(collectionId) ?? false;
	const isCollectionAdmin = session ? isUserCollectionAdmin(session, collectionId) : false;
	const viewer = session
		? {
				id: session.userId,
				username: session.username,
				globalName: session.globalName ?? null,
				email: session.email ?? null,
				avatar: session.avatar ?? null,
				collections: session.collections,
				discriminator: session.discriminator ?? null,
				isCollectionAdmin
			}
		: null;

	const assets = await loadCollectionAssets(collectionId);
	const metaKey = redisKey('collection', 'meta', collectionId);
	const tournamentsKey = redisKey('collection', 'tournaments', collectionId);

	if (!hasMongoConfiguration()) {
		return {
			collection: {
				collectionId,
				name: collectionId === 'default' ? FALLBACK_NAME : collectionId
			},
			tournaments: [],
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
		};
	}

	if (redisAvailable) {
		const [cachedCollection, cachedTournaments] = await Promise.all([
			redisGet<Awaited<ReturnType<typeof getCollectionById>>>(metaKey),
			redisGet<Awaited<ReturnType<typeof listTournaments>>>(tournamentsKey)
		]);

		if (cachedCollection && cachedTournaments) {
			logCache('hit', metaKey);
			logCache('hit', tournamentsKey);
			return {
				collection: cachedCollection,
				tournaments: cachedTournaments,
				viewer,
				hasCollectionAccess,
				isCollectionAdmin,
				assets
			};
		}
		logCache('miss', metaKey);
		logCache('miss', tournamentsKey);
	}

	const existing = await getCollectionById(collectionId);
	if (existing) {
		const tournaments = await listTournaments(collectionId);

		if (redisAvailable) {
			void redisSet(metaKey, existing, { ttlSeconds: COLLECTION_TTL_SECONDS }).catch((err) =>
				console.warn('[collections] Failed to cache collection meta', err)
			);
			void redisSet(tournamentsKey, tournaments, { ttlSeconds: TOURNAMENTS_TTL_SECONDS }).catch(
				(err) => console.warn('[collections] Failed to cache tournaments', err)
			);
			logCache('set', metaKey, { ttlSeconds: COLLECTION_TTL_SECONDS });
			logCache('set', tournamentsKey, { ttlSeconds: TOURNAMENTS_TTL_SECONDS });
		}

		return {
			collection: existing,
			tournaments,
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
		};
	}

	if (collectionId === 'default') {
		// Auto-provision a default collection the first time it is accessed.
		const created = await upsertCollection({
			collectionId: 'default',
			name: FALLBACK_NAME
		});
		const tournaments = await listTournaments('default');

		if (redisAvailable) {
			void redisSet(metaKey, created, { ttlSeconds: COLLECTION_TTL_SECONDS }).catch((err) =>
				console.warn('[collections] Failed to cache default collection meta', err)
			);
			void redisSet(tournamentsKey, tournaments, { ttlSeconds: TOURNAMENTS_TTL_SECONDS }).catch(
				(err) => console.warn('[collections] Failed to cache default tournaments', err)
			);
			logCache('set', metaKey, { ttlSeconds: COLLECTION_TTL_SECONDS });
			logCache('set', tournamentsKey, { ttlSeconds: TOURNAMENTS_TTL_SECONDS });
		}

		return {
			collection: created,
			tournaments,
			viewer,
			hasCollectionAccess,
			isCollectionAdmin,
			assets
		};
	}

	throw error(404, `Collection "${collectionId}" not found.`);
};
