import { redirect, error, type ServerLoad } from '@sveltejs/kit';
import { hasMongoConfiguration } from '$lib/server/mongo/client';

const WHITELIST_USER_IDS = new Set<string>(['138128674359738368']);

const isSessionAdmin = (session: any): boolean => {
	if (!session?.collectionPermissions || typeof session.collectionPermissions !== 'object') return false;
	return Object.values(session.collectionPermissions).some(
		(entry: any) => entry && typeof entry === 'object' && entry.isAdmin
	);
};

export const load: ServerLoad = async ({ locals }) => {
	if (!hasMongoConfiguration()) {
		throw error(503, 'MongoDB is not configured');
	}

	const session = locals.session;
	if (!session) {
		throw redirect(303, '/auth/discord/login');
	}

	if (!WHITELIST_USER_IDS.has(session.userId) || !isSessionAdmin(session)) {
		throw error(403, 'Forbidden');
	}

	return {
		viewer: {
			id: session.userId,
			username: session.username
		}
	};
};
