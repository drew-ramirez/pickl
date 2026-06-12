import { redirect, error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';

const WHITELIST_USER_IDS = new Set<string>(['138128674359738368']);

const isSessionAdmin = (session: any, collectionId: string): boolean => {
	if (!session?.collectionPermissions || typeof session.collectionPermissions !== 'object')
		return false;
	const entry = session.collectionPermissions[collectionId];
	return Boolean(entry?.isAdmin);
};

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured');
	}

	const session = locals.session;
	const collectionId = params.collectionId;

	if (!session || !collectionId) {
		throw redirect(303, '/auth/discord/login');
	}

	if (!WHITELIST_USER_IDS.has(session.userId) || !isSessionAdmin(session, collectionId)) {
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
