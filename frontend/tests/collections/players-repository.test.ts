import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const createIndexes = vi.fn();
  const findOne = vi.fn();
  const updateOne = vi.fn();
  const deleteOne = vi.fn();
  const toArray = vi.fn();
  const sort = vi.fn(() => ({ toArray }));
  const find = vi.fn(() => ({ sort }));
  const collection = { createIndexes, findOne, updateOne, deleteOne, find };

  return {
    createIndexes,
    findOne,
    updateOne,
    deleteOne,
    find,
    sort,
    toArray,
    getDatabase: vi.fn(async () => ({
      collection: vi.fn(() => collection),
    })),
    bumpCacheDomainVersionLater: vi.fn(),
  };
});

vi.mock('$env/dynamic/private', () => ({
  env: {},
}));

vi.mock('$lib/server/mongo/client', () => ({
  getDatabase: mocks.getDatabase,
}));

vi.mock('$lib/server/cache', () => ({
  bumpCacheDomainVersionLater: mocks.bumpCacheDomainVersionLater,
}));

import {
  updateCollectionPlayerPreferences,
  upsertCollectionPlayer,
} from '$lib/server/mongo/collections/players-repository';

describe('collection players repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createIndexes.mockResolvedValue([]);
    mocks.findOne.mockResolvedValue(null);
    mocks.updateOne.mockResolvedValue({ acknowledged: true });
  });

  it('upserts imported players by collection and puuid', async () => {
    const result = await upsertCollectionPlayer({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Imported Player#NA1',
      gameName: 'Imported Player',
      tagLine: 'NA1',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 123,
      importSource: { type: 'bulk-import', importedBy: 'u1' },
    });

    expect(result.status).toBe('imported');
    expect(mocks.updateOne.mock.calls[0][0]).toEqual({
      collectionId: 'summer',
      puuid: 'puuid-1',
    });
    expect(mocks.updateOne.mock.calls[0][1].$set).toMatchObject({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Imported Player#NA1',
      gameName: 'Imported Player',
      tagLine: 'NA1',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 123,
      peakRank: null,
      lastRank: null,
      primaryRole: 'N/A',
      secondaryRole: 'N/A',
    });
    expect(mocks.updateOne.mock.calls[0][2]).toEqual({ upsert: true });
    expect(mocks.bumpCacheDomainVersionLater).toHaveBeenCalledWith(
      'collection',
      ['summer'],
    );
  });

  it('updates existing players and retains old Riot IDs as aliases', async () => {
    mocks.findOne.mockResolvedValueOnce({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Old Name#NA1',
      gameName: 'Old Name',
      tagLine: 'NA1',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 55,
      aliases: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await upsertCollectionPlayer({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'New Name#NA1',
      gameName: 'New Name',
      tagLine: 'NA1',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: null,
      importSource: { type: 'bulk-import', importedBy: 'u1' },
    });

    expect(result.status).toBe('updated');
    expect(mocks.updateOne.mock.calls[0][1].$set.profileIconId).toBe(55);
    expect(mocks.updateOne.mock.calls[0][1].$set.aliases).toEqual([
      expect.objectContaining({
        riotId: 'Old Name#NA1',
        gameName: 'Old Name',
        tagLine: 'NA1',
        platformId: 'NA1',
        source: 'bulk-import',
      }),
    ]);
  });

  it('adds local aliases and managed preferences when linking players', async () => {
    const result = await upsertCollectionPlayer({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Tree Otter#3500',
      gameName: 'Tree Otter',
      tagLine: '3500',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 321,
      localAliasName: 'ABC',
      discordUserId: 'discord-1',
      peakRank: 'Challenger',
      primaryRole: 'Jungle',
      secondaryRole: 'Top',
      aliasSource: 'manual-link',
    });

    expect(result.player).toMatchObject({
      discordUserId: 'discord-1',
      peakRank: 'Challenger',
      primaryRole: 'Jungle',
      secondaryRole: 'Top',
    });
    expect(mocks.updateOne.mock.calls[0][1].$set.localAliases).toEqual([
      expect.objectContaining({
        name: 'ABC',
        normalizedName: 'abc',
        source: 'manual-link',
      }),
    ]);
  });

  it('updates managed preferences without changing the Riot profile', async () => {
    mocks.findOne.mockResolvedValueOnce({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Tree Otter#3500',
      gameName: 'Tree Otter',
      tagLine: '3500',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 321,
      localAliases: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await updateCollectionPlayerPreferences({
      collectionId: 'summer',
      puuid: 'puuid-1',
      peakRank: 'Grandmaster',
      primaryRole: 'Middle',
      secondaryRole: 'Support',
      localAliasName: 'Old Custom Name',
    });

    expect(result).toMatchObject({
      riotId: 'Tree Otter#3500',
      peakRank: 'Grandmaster',
      primaryRole: 'Middle',
      secondaryRole: 'Support',
    });
    expect(mocks.updateOne.mock.calls[0][0]).toEqual({
      collectionId: 'summer',
      puuid: 'puuid-1',
    });
    expect(mocks.updateOne.mock.calls[0][1].$set).toMatchObject({
      peakRank: 'Grandmaster',
      primaryRole: 'Middle',
      secondaryRole: 'Support',
    });
    expect(mocks.updateOne.mock.calls[0][1].$set.localAliases).toEqual([
      expect.objectContaining({
        name: 'Old Custom Name',
        normalizedName: 'old custom name',
      }),
    ]);
  });

  it('clears a legacy default peak rank without discarding current rank', async () => {
    mocks.findOne.mockResolvedValueOnce({
      collectionId: 'summer',
      puuid: 'puuid-1',
      riotId: 'Tree Otter#3500',
      gameName: 'Tree Otter',
      tagLine: '3500',
      platformId: 'NA1',
      accountRegion: 'americas',
      peakRank: 'Unranked',
      lastRank: 'Diamond',
      localAliases: [],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const result = await updateCollectionPlayerPreferences({
      collectionId: 'summer',
      puuid: 'puuid-1',
      peakRank: null,
    });

    expect(result).toMatchObject({
      peakRank: null,
      lastRank: 'Diamond',
    });
    expect(mocks.updateOne.mock.calls[0][1].$set).toMatchObject({
      peakRank: null,
    });
  });
});
