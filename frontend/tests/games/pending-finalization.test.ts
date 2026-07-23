import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  upsertGame: vi.fn(),
  getPendingMatch: vi.fn(),
  completePendingMatch: vi.fn(),
  importVerifiedPendingPlayers: vi.fn(),
  logAdminAction: vi.fn(),
  loadStats: vi.fn(),
  invalidateStatsCache: vi.fn(),
  listTournaments: vi.fn(),
}));

vi.mock('$lib/server/mongo/client', () => ({
  hasMongoConfiguration: vi.fn(() => true),
}));
vi.mock('$lib/server/mongo/games/repository', () => ({
  listGames: vi.fn(),
  upsertGame: mocks.upsertGame,
}));
vi.mock('$lib/server/auth/collection-authorization', () => ({
  canManageMatches: vi.fn(() => true),
  getPermissionUserForSession: vi.fn(async () => ({ userId: 'manager-1' })),
}));
vi.mock('$lib/server/api/admin-auth', () => ({ requireAdmin: vi.fn() }));
vi.mock('$lib/server/admin-logger', () => ({
  logAdminAction: mocks.logAdminAction,
}));
vi.mock('$lib/server/stats-aggregator', () => ({
  invalidateStatsCache: mocks.invalidateStatsCache,
  loadStats: mocks.loadStats,
}));
vi.mock('$lib/server/mongo/tournaments/repository', () => ({
  listTournaments: mocks.listTournaments,
}));
vi.mock('$lib/server/mongo/pending-matches-repository', () => ({
  getPendingMatch: mocks.getPendingMatch,
  completePendingMatch: mocks.completePendingMatch,
}));
vi.mock('$lib/server/inhouse/finalize-player-imports', () => ({
  importVerifiedPendingPlayers: mocks.importVerifiedPendingPlayers,
  buildPlayerImportWarnings: (players: string[]) =>
    players.length ? [{ code: 'players_not_added', players }] : [],
}));

import { POST } from '../../src/routes/api/games/+server';

function pending(
  status: 'ready_for_review' | 'completed' = 'ready_for_review',
) {
  return {
    pendingMatchId: 'pending-1',
    draftPublicId: 'draft-1',
    collectionId: 'summer',
    guildId: 'guild-1',
    createdBy: 'manager-1',
    status,
    teams: [
      {
        side: 'blue',
        name: 'Blue',
        players: [
          {
            role: 'Top',
            displayName: 'Friendly Guest',
            riotId: 'Friendly Guest',
            puuid: null,
          },
        ],
      },
      { side: 'red', name: 'Red', players: [] },
    ],
    parserJobId: 'job-1',
    finalGameSlug: status === 'completed' ? 'saved-game' : null,
    createdAt: new Date(),
    updatedAt: new Date(),
    completedAt: status === 'completed' ? new Date() : null,
    verifiedRiotIdentities: [
      {
        puuid: 'verified-puuid',
        riotId: 'Try Later#NA1',
        gameName: 'Try Later',
        tagLine: 'NA1',
        platformId: 'NA1',
        accountRegion: 'americas',
        profileIconId: 42,
      },
    ],
    unimportedRiotIds: status === 'completed' ? ['Try Later#NA1'] : [],
  };
}

function event(body: Record<string, unknown>) {
  return {
    request: new Request('http://localhost/api/games', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    locals: {
      session: {
        userId: 'manager-1',
        username: 'Manager',
        globalName: 'Collection Manager',
      },
    },
  };
}

function payload(extra: Record<string, unknown> = {}) {
  return {
    collectionId: 'summer',
    pendingMatchId: 'pending-1',
    meta: { date: '2026-07-17' },
    teams: [],
    ...extra,
  };
}

describe('pending match game finalization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPendingMatch.mockResolvedValue(pending());
    mocks.upsertGame.mockResolvedValue({
      slug: 'saved-game',
      upsertedId: 'game-id',
      matchedCount: 0,
      modifiedCount: 0,
    });
    mocks.importVerifiedPendingPlayers.mockResolvedValue([]);
    mocks.completePendingMatch.mockResolvedValue({
      ...pending(),
      status: 'completed',
      finalGameSlug: 'saved-game',
    });
    mocks.logAdminAction.mockResolvedValue(undefined);
    mocks.listTournaments.mockResolvedValue([]);
    mocks.loadStats.mockResolvedValue({});
  });

  it('requires explicit confirmation before saving guest names', async () => {
    const response = await POST(event(payload()) as never);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: 'unlinked_players_confirmation_required',
      players: ['Friendly Guest'],
    });
    expect(mocks.upsertGame).not.toHaveBeenCalled();
  });

  it('saves first, strips the acknowledgement, and completes with import warnings', async () => {
    mocks.importVerifiedPendingPlayers.mockResolvedValue(['Try Later#NA1']);

    const response = await POST(
      event(payload({ acknowledgeUnlinkedPlayers: true })) as never,
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      slug: 'saved-game',
      warnings: [{ code: 'players_not_added', players: ['Try Later#NA1'] }],
    });
    expect(mocks.upsertGame.mock.calls[0]?.[0]).not.toHaveProperty(
      'acknowledgeUnlinkedPlayers',
    );
    expect(mocks.upsertGame.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.importVerifiedPendingPlayers.mock.invocationCallOrder[0] ?? 0,
    );
    expect(mocks.completePendingMatch).toHaveBeenCalledWith(
      expect.objectContaining({ unimportedRiotIds: ['Try Later#NA1'] }),
    );
  });

  it('returns persistent warnings for repeated completed saves', async () => {
    mocks.getPendingMatch.mockResolvedValue(pending('completed'));

    const response = await POST(event(payload()) as never);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      slug: 'saved-game',
      warnings: [{ code: 'players_not_added', players: ['Try Later#NA1'] }],
    });
    expect(mocks.upsertGame).not.toHaveBeenCalled();
    expect(mocks.importVerifiedPendingPlayers).not.toHaveBeenCalled();
  });

  it('does not import players when the game write fails', async () => {
    mocks.upsertGame.mockRejectedValue(new Error('game write failed'));

    await expect(
      POST(event(payload({ acknowledgeUnlinkedPlayers: true })) as never),
    ).rejects.toThrow('game write failed');
    expect(mocks.importVerifiedPendingPlayers).not.toHaveBeenCalled();
    expect(mocks.completePendingMatch).not.toHaveBeenCalled();
  });
});
