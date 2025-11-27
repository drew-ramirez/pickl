import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listAdminLogs } from '$lib/server/mongo/admin-logs-repository';

const WHITELIST_USER_IDS = new Set<string>(['138128674359738368']);

const isSessionAdmin = (session: any): boolean => {
	if (!session?.collectionPermissions || typeof session.collectionPermissions !== 'object') return false;
	return Object.values(session.collectionPermissions).some(
		(entry: any) => entry && typeof entry === 'object' && entry.isAdmin
	);
};

export const GET: RequestHandler = async (event) => {
	if (!hasMongoConfiguration()) {
		return json({ error: 'MongoDB is not configured' }, { status: 503 });
	}

	const session = event.locals.session;
	if (!session) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	if (!WHITELIST_USER_IDS.has(session.userId)) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	if (!isSessionAdmin(session)) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	const url = new URL(event.request.url);
	const action = url.searchParams.get('action') || undefined;
	const actorId = url.searchParams.get('actorId') || undefined;
	const resourceType = url.searchParams.get('resourceType') || undefined;
	const collectionId = url.searchParams.get('collectionId') || undefined;
	const cursor = url.searchParams.get('cursor') || null;
	const limit = url.searchParams.get('limit');

	const { logs, nextCursor } = await listAdminLogs({
		action,
		actorId,
		resourceType,
		collectionId,
		cursor,
		limit: limit ? Number(limit) : undefined
	});

	return json({ data: logs, nextCursor });
};
