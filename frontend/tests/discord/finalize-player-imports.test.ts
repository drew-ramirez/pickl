import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listCollectionPlayers: vi.fn(),
  upsertCollectionPlayer: vi.fn(),
}));

vi.mock('$lib/server/mongo/collections/players-repository', () => ({
  listCollectionPlayers: mocks.listCollectionPlayers,
  upsertCollectionPlayer: mocks.upsertCollectionPlayer,
}));

import {
  buildPlayerImportWarnings,
  importVerifiedPendingPlayers,
} from '../../src/lib/server/inhouse/finalize-player-imports';

const verified = (puuid: string, riotId: string) => {
  const [gameName, tagLine] = riotId.split('#');
  return {
    puuid,
    riotId,
    gameName,
    tagLine,
    platformId: 'NA1' as const,
    accountRegion: 'americas' as const,
    profileIconId: 42,
    lastRank: 'Diamond',
  };
};

describe('finalized in-house player imports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listCollectionPlayers.mockResolvedValue([]);
    mocks.upsertCollectionPlayer.mockResolvedValue({ status: 'imported' });
  });

  it('preserves existing collection PUUIDs and imports only missing verified players', async () => {
    mocks.listCollectionPlayers.mockResolvedValue([{ puuid: 'existing' }]);

    await expect(
      importVerifiedPendingPlayers({
        collectionId: 'summer',
        identities: [
          verified('existing', 'Existing#NA1'),
          verified('new', 'New Player#NA1'),
        ],
        actorId: 'manager-1',
        actorName: 'Manager',
      }),
    ).resolves.toEqual([]);

    expect(mocks.upsertCollectionPlayer).toHaveBeenCalledTimes(1);
    expect(mocks.upsertCollectionPlayer).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionId: 'summer',
        puuid: 'new',
        riotId: 'New Player#NA1',
        peakRank: null,
        lastRank: 'Diamond',
        importSource: expect.objectContaining({
          type: 'discord-inhouse-finalized',
          importedBy: 'manager-1',
        }),
      }),
    );
  });

  it('returns canonical Riot IDs for failed imports without throwing', async () => {
    mocks.upsertCollectionPlayer
      .mockResolvedValueOnce({ status: 'imported' })
      .mockRejectedValueOnce(new Error('database details must stay private'));

    await expect(
      importVerifiedPendingPlayers({
        collectionId: 'summer',
        identities: [
          verified('one', 'Imported#NA1'),
          verified('two', 'Try Later#NA1'),
        ],
        actorId: 'manager-1',
        actorName: 'Manager',
      }),
    ).resolves.toEqual(['Try Later#NA1']);
  });

  it('returns every candidate when the collection lookup is unavailable', async () => {
    mocks.listCollectionPlayers.mockRejectedValue(new Error('unavailable'));

    await expect(
      importVerifiedPendingPlayers({
        collectionId: 'summer',
        identities: [verified('one', 'Try Later#NA1')],
        actorId: 'manager-1',
        actorName: null,
      }),
    ).resolves.toEqual(['Try Later#NA1']);
    expect(mocks.upsertCollectionPlayer).not.toHaveBeenCalled();
  });

  it('builds a stable user-facing warning without duplicate identities', () => {
    expect(
      buildPlayerImportWarnings([
        'Try Later#NA1',
        'Try Later#NA1',
        'Another Player#EUW',
      ]),
    ).toEqual([
      {
        code: 'players_not_added',
        players: ['Try Later#NA1', 'Another Player#EUW'],
      },
    ]);
    expect(buildPlayerImportWarnings([])).toEqual([]);
  });
});
