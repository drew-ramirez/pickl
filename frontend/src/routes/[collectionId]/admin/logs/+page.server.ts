import { redirect, error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
	canViewCollectionAdminLogs,
	getPermissionUserForSession
} from '$lib/server/mongo/users-repository';

const WHITELIST_USER_IDS = new Set<string>(['138128674359738368']);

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
	if (
		!permissionUser ||
		!WHITELIST_USER_IDS.has(session.userId) ||
		!canViewCollectionAdminLogs(permissionUser, collectionId)
	) {
		throw error(403, 'Forbidden');
	}

	return {
		viewer: {
			id: session.userId,
			username: session.username
		},
		collectionId
	};
};
