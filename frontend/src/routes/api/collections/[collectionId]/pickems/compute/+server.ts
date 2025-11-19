import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isUserCollectionAdmin } from '$lib/server/mongo/users-repository';

export const POST: RequestHandler = async (event) => {
	const collectionId = event.params.collectionId ?? 'default';
	const session = event.locals.session;
	if (!session || !isUserCollectionAdmin(session, collectionId)) {
		throw error(403, 'Collection admin permissions are required.');
	}

	let payload: unknown;
	try {
		payload = await event.request.json();
	} catch {
		return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
	}

	const body = (payload ?? {}) as Record<string, unknown>;
	const tournamentId =
		typeof body.tournamentId === 'string' ? body.tournamentId.trim() : '';
	if (!tournamentId) {
		return json({ error: 'tournamentId is required.' }, { status: 400 });
	}

	// TODO: enqueue/trigger the actual Pick'Em computation pipeline once available.
	console.info(
		`[pickems] admin ${session.userId} requested computation for ${collectionId}/${tournamentId}`
	);

	return json(
		{
			data: {
				collectionId,
				tournamentId,
				accepted: true
			}
		},
		{ status: 202 }
	);
};
