import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listGames, upsertGame, type UpsertGamePayload } from '$lib/server/mongo/games-repository';
import { requireAdmin } from '$lib/server/api/admin-auth';
import { isUserCollectionAdmin } from '$lib/server/mongo/users-repository';
import { logAdminAction } from '$lib/server/admin-logger';

function ensureMongo(): void {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured. Set MONGODB_URI to enable this endpoint.');
	}
}

function sanitizeGamePayload(input: unknown): UpsertGamePayload | null {
	if (!input || typeof input !== 'object') return null;

	const candidate = input as Record<string, unknown>;

	if (!candidate.meta || typeof candidate.meta !== 'object') return null;
	if (!Array.isArray(candidate.teams)) return null;

	const reserved = new Set(['_id', 'createdAt', 'updatedAt']);

	const sanitized: UpsertGamePayload = {
		slug: typeof candidate.slug === 'string' ? candidate.slug : undefined,
		meta: candidate.meta as UpsertGamePayload['meta'],
		teams: candidate.teams as UpsertGamePayload['teams']
	};

	for (const [key, value] of Object.entries(candidate)) {
		if (key === 'slug' || key === 'meta' || key === 'teams') continue;
		if (reserved.has(key)) continue;
		(sanitized as Record<string, unknown>)[key] = value;
	}

	return sanitized;
}

export const GET: RequestHandler = async (event) => {
	ensureMongo();
	requireAdmin(event);

	const games = await listGames();

	const data = games.map(({ _id, ...rest }) => ({
		id: _id.toString(),
		...rest
	}));

	return json({ data });
};

export const POST: RequestHandler = async (event) => {
	ensureMongo();

	let body: unknown;

	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
	}

	const payload = sanitizeGamePayload(body);

	if (!payload) {
		return json(
			{
				error:
					'Invalid game payload. Expected an object with at least "meta" and "teams" properties.'
			},
			{ status: 400 }
		);
	}

	const session = event.locals.session;
	if (!session) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const targetCollections = new Set<string>();
	if (Array.isArray(payload.collectionIds)) {
		for (const id of payload.collectionIds) {
			if (typeof id === 'string' && id.trim().length) targetCollections.add(id.trim());
		}
	}
	if (typeof payload.leagueId === 'string' && payload.leagueId.trim().length) {
		targetCollections.add(payload.leagueId.trim());
	}

	if (!targetCollections.size) {
		return json({ error: 'collectionIds required to save a game' }, { status: 400 });
	}

	const unauthorized = Array.from(targetCollections).filter(
		(id) => !isUserCollectionAdmin(session, id)
	);

	if (unauthorized.length) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	payload.collectionIds = Array.from(targetCollections);

	const result = await upsertGame(payload);

	const isCreate = Boolean(result.upsertedId);
	const hasScreenshotImport =
		Array.isArray(payload.sources) &&
		payload.sources.some(
			(src: any) =>
				src &&
				typeof src === 'object' &&
				(src.reference === 'screenshot-import' || src.type === 'upload')
		);
	const action = hasScreenshotImport
		? 'upload_screenshot'
		: isCreate
			? 'create_match'
			: 'edit_match';
	const primaryCollectionId = payload.collectionIds?.[0] ?? null;

	void logAdminAction({
		action,
		actorId: session.userId,
		actorName: session.username ?? null,
		collectionId: primaryCollectionId,
		resourceType: 'game',
		resourceId: result.slug ?? payload.slug ?? null,
		meta: {
			upsertedId: result.upsertedId,
			matchedCount: result.matchedCount,
			modifiedCount: result.modifiedCount,
			collectionIds: payload.collectionIds,
			leagueId: payload.leagueId ?? null,
			slug: result.slug ?? payload.slug ?? null,
			actionType: action,
			source: hasScreenshotImport ? 'screenshot-import' : 'manual'
		},
		event
	}).catch((err) => {
		console.error('[admin-log] failed to log game upsert', err);
	});

	return json(
		{
			slug: result.slug,
			upsertedId: result.upsertedId,
			matchedCount: result.matchedCount,
			modifiedCount: result.modifiedCount
		},
		{ status: result.upsertedId ? 201 : 200 }
	);
};
