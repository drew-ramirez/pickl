import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const mocks = vi.hoisted(() => {
  const createIndexes = vi.fn();
  const updateOne = vi.fn();
  const toArray = vi.fn();
  const aggregateToArray = vi.fn();
  const limit = vi.fn(() => ({ toArray }));
  const skip = vi.fn(() => ({ limit }));
  const sort = vi.fn(() => ({ skip, limit }));
  const find = vi.fn(() => ({ sort }));
  const aggregate = vi.fn(() => ({ toArray: aggregateToArray }));
  const collection = vi.fn(() => ({
    createIndexes,
    updateOne,
    find,
    aggregate,
  }));
  const env: Record<string, string> = {};

  return {
    createIndexes,
    updateOne,
    find,
    toArray,
    aggregate,
    aggregateToArray,
    collection,
    env,
    getDatabase: vi.fn(() => ({ collection })),
    bumpCacheDomainVersionLater: vi.fn(),
  };
});

const {
  createIndexes,
  updateOne,
  find,
  toArray,
  aggregate,
  aggregateToArray,
  getDatabase,
  bumpCacheDomainVersionLater,
} = mocks;

vi.mock('$env/dynamic/private', () => ({
  env: mocks.env,
}));

vi.mock('$lib/server/mongo/client', () => ({
  getDatabase: mocks.getDatabase,
}));

vi.mock('$lib/server/cache', () => ({
  bumpCacheDomainVersionLater: mocks.bumpCacheDomainVersionLater,
}));

import {
  MATCH_SUMMARY_PROJECTION,
  STATS_GAME_PROJECTION,
  encodeGameCursor,
  buildPickupSeasonCountsPipeline,
  listGamesCursorPage,
  searchGames,
  upsertGame,
} from '$lib/server/mongo/games/repository';

describe('games repository query helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(mocks.env)) delete mocks.env[key];
    createIndexes.mockResolvedValue([]);
    toArray.mockResolvedValue([]);
    aggregateToArray.mockResolvedValue([]);
    updateOne.mockResolvedValue({
      upsertedId: 'abc123',
      matchedCount: 0,
      modifiedCount: 0,
    });
  });

  it('keeps stats and match summary reads on explicit projections', () => {
    expect(STATS_GAME_PROJECTION).toMatchObject({
      meta: 1,
      scope: 1,
      tournamentId: 1,
      'teams.players.damage_dealt.total_to_champions': 1,
      'teams.players.vision.wards_placed': 1,
    });
    expect(MATCH_SUMMARY_PROJECTION).toMatchObject({
      meta: 1,
      'teams.players.damage_dealt': 1,
      'teams.players.damage_taken_and_healed': 1,
      'teams.players.income_and_minions': 1,
    });
  });

  it('builds pickup season counts as a Mongo aggregation', () => {
    expect(buildPickupSeasonCountsPipeline('tcs')).toEqual([
      {
        $match: {
          $and: [{ collectionId: 'tcs' }, { scope: 'pickup' }],
        },
      },
      {
        $project: {
          yearMatch: {
            $regexFind: {
              input: { $ifNull: [{ $toString: '$meta.date' }, ''] },
              regex: /(20\d{2}|19\d{2})/,
            },
          },
        },
      },
      { $project: { year: { $arrayElemAt: ['$yearMatch.captures', 0] } } },
      { $match: { year: { $type: 'string' } } },
      { $group: { _id: { $concat: ['S', '$year'] }, games: { $sum: 1 } } },
      { $sort: { _id: -1 } },
    ]);
  });

  it('bumps game cache versions for affected collections after game writes', async () => {
    await upsertGame({
      slug: 'summer-final',
      collectionIds: ['Summer'],
      leagueId: 'Legacy',
      meta: { date: '2026-01-01' },
      teams: [{ name: 'Blue Side' }, { name: 'Red Side' }],
    });

    expect(updateOne).toHaveBeenCalledOnce();
    expect(updateOne.mock.calls[0][0]).toEqual({
      collectionId: 'Summer',
      slug: 'summer-final',
    });
    expect(updateOne.mock.calls[0][1].$set).toMatchObject({
      collectionId: 'Summer',
      scope: 'pickup',
    });
    expect(updateOne.mock.calls[0][1].$set.collectionIds).toBeUndefined();
    expect(updateOne.mock.calls[0][1].$set.leagueId).toBeUndefined();
    expect(bumpCacheDomainVersionLater).toHaveBeenCalledWith('games', [
      'summer',
    ]);
    expect(bumpCacheDomainVersionLater).not.toHaveBeenCalledWith('games', [
      'legacy',
    ]);
  });

  it('applies cursor pagination filters after collection scope', async () => {
    const cursorId = new ObjectId('666000000000000000000000');
    const cursorDate = new Date('2026-01-03T00:00:00.000Z');
    const docs = [
      {
        _id: new ObjectId('666000000000000000000001'),
        createdAt: new Date('2026-01-02'),
      },
      {
        _id: new ObjectId('666000000000000000000002'),
        createdAt: new Date('2026-01-01'),
      },
      {
        _id: new ObjectId('666000000000000000000003'),
        createdAt: new Date('2025-12-31'),
      },
    ];
    toArray.mockResolvedValueOnce(docs);

    const result = await listGamesCursorPage('tcs', undefined, {
      limit: 2,
      cursor: encodeGameCursor({ _id: cursorId, createdAt: cursorDate }),
    });

    const filter = (find.mock.calls as unknown as any[][])[0][0];
    expect(filter.$or[0].collectionId).toBe('tcs');
    expect(filter.$or[0].createdAt.$lt.toISOString()).toBe(
      '2026-01-03T00:00:00.000Z',
    );
    expect(filter.$or[1].collectionId).toBe('tcs');
    expect(filter.$or[1].createdAt.toISOString()).toBe(
      '2026-01-03T00:00:00.000Z',
    );
    expect(filter.$or[1]._id.$lt.toString()).toBe(cursorId.toString());
    expect(result.docs).toHaveLength(2);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBeTruthy();
  });

  it('uses Atlas Search aggregation as the primary search path', async () => {
    aggregateToArray.mockResolvedValueOnce([
      { _id: new ObjectId('666000000000000000000010'), slug: 'summer-final' },
    ]);

    const result = await searchGames({
      collectionId: 'tcs',
      query: 'final',
      limit: 3,
    });

    expect(result).toHaveLength(1);
    expect(aggregate).toHaveBeenCalledOnce();
    const pipeline = (
      aggregate.mock.calls as unknown as any[][]
    )[0][0] as any[];
    expect(pipeline[0]).toMatchObject({
      $search: {
        index: 'games_search',
        compound: {
          filter: [{ equals: { path: 'collectionId', value: 'tcs' } }],
        },
      },
    });
    expect(find).not.toHaveBeenCalled();
  });

  it('requires an explicit env flag before using regex search fallback', async () => {
    aggregateToArray.mockRejectedValueOnce(new Error('search index missing'));

    await expect(
      searchGames({ collectionId: 'tcs', query: 'final' }),
    ).rejects.toThrow('regex fallback is disabled');

    mocks.env.ALLOW_MONGO_REGEX_SEARCH = '1';
    aggregateToArray.mockRejectedValueOnce(new Error('search index missing'));
    toArray.mockResolvedValueOnce([
      { _id: new ObjectId('666000000000000000000011'), slug: 'fallback-final' },
    ]);

    await expect(
      searchGames({ collectionId: 'tcs', query: 'final' }),
    ).resolves.toHaveLength(1);
    expect(find).toHaveBeenCalledWith(
      {
        $and: [
          { collectionId: 'tcs' },
          expect.objectContaining({
            $or: expect.arrayContaining([
              { slug: { $regex: 'final', $options: 'i' } },
            ]),
          }),
        ],
      },
      expect.any(Object),
    );
  });
});
