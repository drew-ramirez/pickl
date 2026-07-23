import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InhouseDraftSession } from '../../src/lib/server/mongo/draft/inhouse-sessions-repository';
import { defaultRankPoints } from '../../src/lib/utils/inhouse-draft';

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

vi.mock('../../src/lib/server/mongo/client', () => ({
  getDatabase: vi.fn(async () => mongo.database),
}));

import {
  activateInhouseDraftSession,
  createInhouseDraftPreview,
} from '../../src/lib/server/mongo/draft/inhouse-sessions-repository';

function session(state: InhouseDraftSession['state']): InhouseDraftSession {
  const now = new Date();
  return {
    publicId: 'abcdefgh',
    state,
    collectionId: 'collection',
    guildId: '100',
    creatorDiscordUserId: '200',
    sourceInteractionId: '300',
    platformId: 'NA1',
    seed: {
      participantCount: 6,
      participants: Array.from({ length: 6 }, (_, index) => ({
        displayName: `Player ${index}`,
        riotId: `Player ${index}`,
        puuid: null,
      })),
      region: 'na',
      rankPoints: defaultRankPoints,
    },
    createdAt: now,
    updatedAt: now,
    lastAccessedAt: null,
    expiresAt: new Date(now.getTime() + 60_000),
  };
}

describe('Discord in-house session idempotency', () => {
  beforeEach(() => {
    mongo.collection.findOne.mockReset();
    mongo.collection.findOneAndUpdate.mockReset();
    mongo.collection.insertOne.mockReset();
  });

  it('returns the original preview for a retried interaction id', async () => {
    const original = session('preview');
    mongo.collection.findOne.mockResolvedValueOnce(original);

    const result = await createInhouseDraftPreview({
      collectionId: 'collection',
      guildId: '100',
      creatorDiscordUserId: '200',
      sourceInteractionId: '300',
      platformId: 'NA1',
      seed: original.seed,
    });

    expect(result).toBe(original);
    expect(mongo.collection.insertOne).not.toHaveBeenCalled();
  });

  it('returns the existing active session for a repeated confirmation', async () => {
    const active = session('active');
    mongo.collection.findOneAndUpdate.mockResolvedValueOnce(null);
    mongo.collection.findOne.mockResolvedValueOnce(active);

    await expect(
      activateInhouseDraftSession({ publicId: 'abcdefgh', guildId: '100' }),
    ).resolves.toEqual({ session: active, alreadyActive: true });
  });
});
