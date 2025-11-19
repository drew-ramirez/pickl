import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { getPickEmTemplate, upsertPickEmTemplate } from '$lib/server/mongo/pickems-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import { enqueuePickemComputation } from '$lib/server/pickems/computation-queue';
import { isUserCollectionAdmin } from '$lib/server/mongo/users-repository';
import { normalizePickemStatus } from '$lib/server/pickems/status-utils';

export const POST: RequestHandler = async (event) => {
	if (!hasMongoConfiguration()) {
		return json({ error: 'PickEms storage is not configured.' }, { status: 503 });
	}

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
	const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId.trim() : '';
	if (!tournamentId) {
		return json({ error: 'tournamentId is required.' }, { status: 400 });
	}

	const template =
		(await getPickEmTemplate(collectionId, tournamentId)) ??
		createDefaultPickemTemplate(collectionId, tournamentId);
	const status = normalizePickemStatus(template.computationStatus);

	if (status === 'processing') {
		return json({ error: 'PickEms computation is already in progress.' }, { status: 409 });
	}
	if (status === 'processed') {
		return json({ error: 'PickEms have already been computed for this tournament.' }, { status: 409 });
	}

	const now = new Date().toISOString();
	await upsertPickEmTemplate({
		...template,
		computationStatus: 'processing',
		computationRequestedAt: now,
		computationError: null,
		updatedAt: new Date()
	});

	await enqueuePickemComputation({
		collectionId,
		tournamentId,
		requestedBy: session.userId,
		requestedAt: now
	});

	return json(
		{
			data: {
				collectionId,
				tournamentId,
				status: 'processing',
				requestedAt: now
			}
		},
		{ status: 202 }
	);
};
