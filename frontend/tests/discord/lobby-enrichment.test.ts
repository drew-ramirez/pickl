import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectionPlayerDocument } from '../../src/lib/types/collection-player';

const mocks = vi.hoisted(() => ({
  listCollectionPlayers: vi.fn(),
  upsertCollectionPlayer: vi.fn(),
  updateCollectionPersonPreference: vi.fn(),
  riotProfileApiConfigured: vi.fn(),
  resolveRiotProfileByRiotId: vi.fn(),
}));

vi.mock('$lib/server/mongo/collections/players-repository', () => ({
  listCollectionPlayers: mocks.listCollectionPlayers,
  upsertCollectionPlayer: mocks.upsertCollectionPlayer,
}));

vi.mock('$lib/server/mongo/collections/person-preferences-repository', () => ({
  updateCollectionPersonPreference: mocks.updateCollectionPersonPreference,
}));

vi.mock('$lib/server/riot/profile-sync', () => ({
  riotProfileApiConfigured: mocks.riotProfileApiConfigured,
  resolveRiotProfileByRiotId: mocks.resolveRiotProfileByRiotId,
}));

import { enrichInhouseLobby } from '../../src/lib/server/inhouse/lobby-enrichment';

function player(
  index: number,
  overrides: Partial<CollectionPlayerDocument> = {},
) {
  return {
    collectionId: 'summer',
    puuid: `puuid-${index}`,
    riotId: `Known ${index}#NA1`,
    gameName: `Known ${index}`,
    tagLine: 'NA1',
    platformId: 'NA1' as const,
    accountRegion: 'americas' as const,
    peakRank: 'Gold',
    primaryRole: 'Middle' as const,
    secondaryRole: 'Support' as const,
    ...overrides,
  } satisfies CollectionPlayerDocument;
}

function request(names: string[]) {
  return enrichInhouseLobby({
    rawText: names.join('\n'),
    collectionId: 'summer',
    platformId: 'NA1',
  });
}

describe('in-house lobby enrichment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.riotProfileApiConfigured.mockReturnValue(true);
    mocks.listCollectionPlayers.mockResolvedValue(
      Array.from({ length: 5 }, (_, index) => player(index + 1)),
    );
  });

  it('uses collection identities without Riot requests or writes', async () => {
    const existing = player(6, {
      localAliases: [
        {
          name: 'Drew',
          normalizedName: 'drew',
          addedAt: new Date('2026-07-01T00:00:00.000Z'),
        },
      ],
    });
    mocks.listCollectionPlayers.mockResolvedValue([
      ...Array.from({ length: 5 }, (_, index) => player(index + 1)),
      existing,
    ]);

    const result = await request([
      'Drew',
      ...Array.from({ length: 5 }, (_, index) => `Known ${index + 1}`),
    ]);

    expect(result).toMatchObject({ ok: true });
    expect(mocks.resolveRiotProfileByRiotId).not.toHaveBeenCalled();
    expect(mocks.upsertCollectionPlayer).not.toHaveBeenCalled();
    expect(mocks.updateCollectionPersonPreference).not.toHaveBeenCalled();
  });

  it('rejects an ambiguous collection name instead of treating it as a guest', async () => {
    mocks.listCollectionPlayers.mockResolvedValue([
      ...Array.from({ length: 5 }, (_, index) => player(index + 1)),
      player(6, { riotId: 'Shared#1111', gameName: 'Shared', tagLine: '1111' }),
      player(7, { riotId: 'Shared#2222', gameName: 'Shared', tagLine: '2222' }),
    ]);

    await expect(
      request([
        'Shared',
        ...Array.from({ length: 5 }, (_, index) => `Known ${index + 1}`),
      ]),
    ).resolves.toMatchObject({
      ok: false,
      error: expect.stringContaining('Game Name#TAG'),
    });
    expect(mocks.resolveRiotProfileByRiotId).not.toHaveBeenCalled();
  });

  it('keeps an unknown full Riot ID as a verified deferred identity', async () => {
    mocks.resolveRiotProfileByRiotId.mockResolvedValue({
      puuid: 'verified-puuid',
      riotId: 'New Player#NA1',
      gameName: 'New Player',
      tagLine: 'NA1',
      platformId: 'NA1',
      accountRegion: 'americas',
      profileIconId: 321,
      currentRank: 'Diamond',
      currentRankResolved: true,
    });

    const result = await request([
      'New Player#NA1',
      ...Array.from({ length: 5 }, (_, index) => `Known ${index + 1}`),
    ]);

    expect(result).toMatchObject({
      ok: true,
      seed: {
        participants: expect.arrayContaining([
          expect.objectContaining({
            displayName: 'New Player#NA1',
            puuid: 'verified-puuid',
            lastRank: 'Diamond',
            rankBucket: 'Diamond',
            verifiedRiotIdentity: expect.objectContaining({
              puuid: 'verified-puuid',
              riotId: 'New Player#NA1',
              lastRank: 'Diamond',
            }),
          }),
        ]),
      },
    });
    expect(mocks.upsertCollectionPlayer).not.toHaveBeenCalled();
    expect(mocks.updateCollectionPersonPreference).not.toHaveBeenCalled();
  });

  it('keeps an unknown bare name as a session-only guest', async () => {
    const result = await request([
      'Friendly Guest',
      ...Array.from({ length: 5 }, (_, index) => `Known ${index + 1}`),
    ]);

    expect(result).toMatchObject({
      ok: true,
      seed: {
        participants: expect.arrayContaining([
          expect.objectContaining({
            displayName: 'Friendly Guest',
            puuid: null,
            rankBucket: 'Unranked',
          }),
        ]),
      },
    });
    expect(mocks.resolveRiotProfileByRiotId).not.toHaveBeenCalled();
    expect(mocks.upsertCollectionPlayer).not.toHaveBeenCalled();
    expect(mocks.updateCollectionPersonPreference).not.toHaveBeenCalled();
  });
});
