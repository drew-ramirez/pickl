import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
	canManageCollectionMembers,
	getPermissionUserForSession,
	listCollectionMembers
} from '$lib/server/mongo/users-repository';

export const GET: RequestHandler = async (event) => {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured.');
	}

	const collectionId = event.params.collectionId ?? 'default';
	const session = event.locals.session;
	if (!session) {
		throw error(401, 'Authentication required.');
	}
	const permissionUser = await getPermissionUserForSession(session);
	if (!permissionUser || !canManageCollectionMembers(permissionUser, collectionId)) {
		throw error(403, 'Collection admin permissions are required.');
	}

	return json({ data: await listCollectionMembers(collectionId) });
};
