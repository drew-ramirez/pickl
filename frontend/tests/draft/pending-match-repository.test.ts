import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PendingMatchDocument } from '../../src/lib/server/mongo/pending-matches-repository';

const mongo = vi.hoisted(() => {
  const collection = {
    createIndexes: vi.fn().mockResolvedValue([]),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    insertOne: vi.fn(),
  };
  return {
    collection,
    database: { collection: vi.fn(() => collection) },
  };
});

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('../../src/lib/server/mongo/client', () => ({
  getDatabase: vi.fn(async () => mongo.database),
}));

import {
  completePendingMatch,
  createPendingMatch,
  serializePendingMatch,
} from '../../src/lib/server/mongo/pending-matches-repository';

function pending(): PendingMatchDocument {
  const now = new Date('2026-07-17T12:00:00.000Z');
  return {
    pendingMatchId: 'pending-1',
    draftPublicId: 'draft-1',
    collectionId: 'summer',
    guildId: 'guild-1',
    createdBy: 'manager-1',
    status: 'ready_for_review',
    teams: [
      { side: 'blue', name: 'Blue', players: [] },
      { side: 'red', name: 'Red', players: [] },
    ],
    parserJobId: 'job-1',
    finalGameSlug: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    verifiedRiotIdentities: [
      {
        puuid: 'verified-puuid',
        riotId: 'Verified#NA1',
        gameName: 'Verified',
        tagLine: 'NA1',
        platformId: 'NA1',
        accountRegion: 'americas',
        profileIconId: 42,
      },
    ],
    unimportedRiotIds: ['Try Later#NA1'],
  };
}

describe('pending match repository', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mongo.collection.createIndexes.mockResolvedValue([]);
    mongo.collection.findOne.mockResolvedValue(null);
    mongo.collection.insertOne.mockResolvedValue({ acknowledged: true });
  });

  it('keeps deferred identities and import failures out of browser JSON', () => {
    const serialized = serializePendingMatch(pending());

    expect(serialized).not.toHaveProperty('verifiedRiotIdentities');
    expect(serialized).not.toHaveProperty('unimportedRiotIds');
    expect(serialized).toMatchObject({
      pendingMatchId: 'pending-1',
      createdAt: '2026-07-17T12:00:00.000Z',
    });
  });

  it('stores verified identities with a newly created pending match', async () => {
    const verifiedRiotIdentities = pending().verifiedRiotIdentities ?? [];
    await createPendingMatch({
      draftPublicId: 'draft-1',
      collectionId: 'summer',
      guildId: 'guild-1',
      createdBy: 'manager-1',
      teams: pending().teams,
      verifiedRiotIdentities,
    });

    expect(mongo.collection.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({
        verifiedRiotIdentities,
        unimportedRiotIds: [],
      }),
    );
  });

  it('deduplicates failed Riot IDs when completing a match', async () => {
    mongo.collection.findOneAndUpdate.mockResolvedValue(pending());

    await completePendingMatch({
      collectionId: 'summer',
      pendingMatchId: 'pending-1',
      finalGameSlug: 'game-1',
      unimportedRiotIds: ['Try Later#NA1', 'Try Later#NA1', ''],
    });

    expect(mongo.collection.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          finalGameSlug: 'game-1',
          unimportedRiotIds: ['Try Later#NA1'],
        }),
      }),
      { returnDocument: 'after' },
    );
  });
});
