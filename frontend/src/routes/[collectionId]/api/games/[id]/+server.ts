import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { getGameBySlugOrId } from '$lib/server/mongo/games-repository';

export const GET: RequestHandler = async ({ params }) => {
	if (!hasMongoConfiguration()) {
		return json({ error: 'MongoDB not configured' }, { status: 503 });
	}

	const id = params.id;
	const collectionId = params.collectionId;
	if (!id) return json({ error: 'Missing id' }, { status: 400 });

	const game = await getGameBySlugOrId(id);
	if (!game) return json({ error: 'Not found' }, { status: 404 });

	if (collectionId) {
		const belongs =
			(game.collectionIds ?? []).includes(collectionId) || game.leagueId === collectionId;
		if (!belongs) return json({ error: 'Not found' }, { status: 404 });
	}

	const { _id, ...rest } = game;
	return json({ id: _id?.toString?.() ?? id, ...rest });
};
