import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const session = locals.session;
	const collectionId = params.collectionId;

	if (!session || !collectionId) {
		throw error(401, 'Authentication required');
	}

	const permission = session.collectionPermissions?.[collectionId];
	if (!permission?.isAdmin) {
		throw error(403, 'You do not have access to this tool');
	}

	return {};
};
