import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPickEmTemplate } from '$lib/server/mongo/pickems-repository';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import { normalizePickemStatus } from '$lib/server/pickems/status-utils';

export const GET: RequestHandler = async ({ params, url }) => {
	const collectionId = params.collectionId ?? 'default';
	const tournamentId = url.searchParams.get('tournamentId')?.trim();
	if (!tournamentId) {
		return json({ error: 'tournamentId is required.' }, { status: 400 });
	}

	const template =
		(await getPickEmTemplate(collectionId, tournamentId)) ??
		createDefaultPickemTemplate(collectionId, tournamentId);
	const status = normalizePickemStatus(template.computationStatus);

	return json({
		data: {
			collectionId,
			tournamentId,
			status,
			completedAt: template.computationCompletedAt ?? null,
			error: template.computationError ?? null
		}
	});
};
