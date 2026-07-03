import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const mocks = vi.hoisted(() => {
	const toArray = vi.fn();
	const aggregateToArray = vi.fn();
	const limit = vi.fn(() => ({ toArray }));
	const sort = vi.fn(() => ({ limit }));
	const find = vi.fn(() => ({ sort }));
	const aggregate = vi.fn(() => ({ toArray: aggregateToArray }));
	const collection = vi.fn(() => ({ find, aggregate }));
	const env: Record<string, string> = {};

	return {
		find,
		toArray,
		aggregate,
		aggregateToArray,
		collection,
		env,
		getDatabase: vi.fn(() => ({ collection }))
	};
});

const { find, toArray, aggregate, aggregateToArray } = mocks;

vi.mock('$env/dynamic/private', () => ({
	env: mocks.env
}));

vi.mock('$lib/server/mongo/client', () => ({
	getDatabase: mocks.getDatabase
}));

import { SEARCH_RESULT_PROJECTION, searchGames } from '$lib/server/mongo/games-repository';

describe('games repository search', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		for (const key of Object.keys(mocks.env)) delete mocks.env[key];
		toArray.mockResolvedValue([]);
		aggregateToArray.mockResolvedValue([]);
	});

	it('keeps search reads on an explicit projection', () => {
		expect(SEARCH_RESULT_PROJECTION).toMatchObject({
			slug: 1,
			collectionId: 1,
			meta: 1,
			'teams.players.summoner': 1,
			'teams.players.champion': 1
		});
	});

	it('uses Atlas Search aggregation as the primary search path', async () => {
		aggregateToArray.mockResolvedValueOnce([
			{ _id: new ObjectId('666000000000000000000010'), slug: 'summer-final' }
		]);

		const result = await searchGames({ collectionId: 'tcs', query: 'final', limit: 3 });

		expect(result).toHaveLength(1);
		expect(aggregate).toHaveBeenCalledOnce();
		const pipeline = (aggregate.mock.calls as unknown as any[][])[0][0] as any[];
		expect(pipeline[0]).toMatchObject({
			$search: {
				index: 'games_search',
				compound: {
					filter: [{ equals: { path: 'collectionId', value: 'tcs' } }]
				}
			}
		});
		expect(pipeline).toEqual(expect.arrayContaining([{ $limit: 3 }]));
		expect(find).not.toHaveBeenCalled();
	});

	it('requires an explicit env flag before using regex search fallback', async () => {
		aggregateToArray.mockRejectedValueOnce(new Error('search index missing'));

		await expect(searchGames({ collectionId: 'tcs', query: 'final' })).rejects.toThrow(
			'regex fallback is disabled'
		);

		mocks.env.ALLOW_MONGO_REGEX_SEARCH = '1';
		aggregateToArray.mockRejectedValueOnce(new Error('search index missing'));
		toArray.mockResolvedValueOnce([
			{ _id: new ObjectId('666000000000000000000011'), slug: 'fallback-final' }
		]);

		await expect(searchGames({ collectionId: 'tcs', query: 'final' })).resolves.toHaveLength(1);
		expect(find).toHaveBeenCalledWith(
			{
				$and: [
					{ collectionId: 'tcs' },
					expect.objectContaining({
						$or: expect.arrayContaining([{ slug: { $regex: 'final', $options: 'i' } }])
					})
				]
			},
			expect.objectContaining({ projection: SEARCH_RESULT_PROJECTION })
		);
	});
});
