import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listAdminLogs, getAdminLogOptions } from '$lib/server/mongo/admin-logs-repository';
import { listAdminsForCollections } from '$lib/server/mongo/users-repository';

const WHITELIST_USER_IDS = new Set<string>(['138128674359738368']);

const isSessionAdmin = (session: any): boolean => {
	if (!session?.collectionPermissions || typeof session.collectionPermissions !== 'object')
		return false;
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

	const adminCollections = Object.entries(session.collectionPermissions ?? {})
		.filter(([, entry]) => entry?.isAdmin)
		.map(([id]) => id);

	if (!adminCollections.length) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	const url = new URL(event.request.url);
	const action = url.searchParams.get('action') || undefined;
	const actorId = url.searchParams.get('actorId') || undefined;
	const resourceType = url.searchParams.get('resourceType') || undefined;
	const requestedCollection = url.searchParams.get('collectionId') || undefined;
	const collectionId =
		requestedCollection && adminCollections.includes(requestedCollection)
			? requestedCollection
			: adminCollections[0];
	const cursor = url.searchParams.get('cursor') || null;
	const limit = url.searchParams.get('limit');
	const includeOptions = url.searchParams.get('includeOptions') === 'true';

	const { logs, nextCursor } = await listAdminLogs({
		action,
		actorId,
		resourceType,
		collectionId,
		cursor,
		limit: limit ? Number(limit) : undefined
	});

	const [options, admins] = includeOptions
		? await Promise.all([
				getAdminLogOptions({ collectionId }),
				listAdminsForCollections(adminCollections)
			])
		: [null, null];

	const actors = admins
		? admins
				.filter((a) => a && a.userId)
				.map((a) => ({ id: a.userId, name: a.username ?? a.userId }))
		: [];

	return json({
		data: logs,
		nextCursor,
		options,
		collectionId,
		allowedCollections: adminCollections,
		actors
	});
};
