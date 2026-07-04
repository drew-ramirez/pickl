import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
	canManageCollectionMembers,
	getPermissionUserForSession,
	getUserCollectionRole,
	listCollectionMembers
} from '$lib/server/mongo/users-repository';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured');
	}

	const session = locals.session;
	const collectionId = params.collectionId;
	if (!session || !collectionId) {
		throw redirect(303, '/auth/discord/login');
	}

	const permissionUser = await getPermissionUserForSession(session);
	if (!permissionUser || !canManageCollectionMembers(permissionUser, collectionId)) {
		throw error(403, 'Forbidden');
	}

	return {
		collectionId,
		viewer: {
			id: session.userId,
			username: session.username,
			role: getUserCollectionRole(permissionUser, collectionId)
		},
		members: await listCollectionMembers(collectionId)
	};
};
