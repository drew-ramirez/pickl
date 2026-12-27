import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tournamentFixture } from './tournament-fixture';

const mocks = vi.hoisted(() => ({
  claim: vi.fn(),
  update: vi.fn(),
  reserve: vi.fn(),
  games: vi.fn(),
  match: vi.fn(),
  account: vi.fn(),
  provider: vi.fn(),
  tournament: vi.fn(),
  code: vi.fn(),
  upsert: vi.fn(),
  indexes: vi.fn(),
  config: {
    key: 'test-key',
    mode: 'live',
    callbackUrl: 'https://pickl.lol/callback',
    providerKey: 'provider-key',
  },
}));
vi.mock('$lib/server/riot/tournament-config', () => ({
  tournamentConfiguration: () => mocks.config,
}));
vi.mock('$lib/server/mongo/riot-tournaments-repository', () => ({
  claimRiotMatch: mocks.claim,
  updateRiotMatch: mocks.update,
  reserveRiotMatch: mocks.reserve,
  getRiotProvider: vi.fn().mockResolvedValue({ providerId: 1 }),
  saveRiotProvider: vi.fn(),
}));
vi.mock('$lib/server/mongo/games/repository', () => ({
  ensureGameIndexes: mocks.indexes,
  upsertGame: mocks.upsert,
}));
vi.mock('$lib/server/riot-cdragon-cache', () => ({
  riotCdragonCacheKey: () => 'champions',
  loadCachedRiotJson: vi.fn().mockResolvedValue({ '1': 'Annie', '2': 'Olaf' }),
}));
vi.mock('$lib/server/riot/tournament-client', async (original) => {
  const actual =
    await original<typeof import('$lib/server/riot/tournament-client')>();
  return {
    ...actual,
    RiotTournamentClient: class {
      games = mocks.games;
      match = mocks.match;
      account = mocks.account;
      provider = mocks.provider;
      tournament = mocks.tournament;
      code = mocks.code;
    },
  };
});
import {
  processNextRiotMatch,
  createRiotTournamentMatch,
} from '$lib/server/riot/tournament-service';
import { RiotApiError } from '$lib/server/riot/tournament-client';
import { createHash } from 'node:crypto';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.config.mode = 'live';
  const fixture = tournamentFixture();
  mocks.claim.mockResolvedValue({
    id: 'job-id',
    collectionId: fixture.collectionId,
    mode: 'live',
    code: fixture.code,
    metadata: 'metadata',
    teams: fixture.teams,
    providerKey: 'provider-key',
    lockId: 'lease-owner',
    attempts: 1,
  });
  mocks.games.mockResolvedValue([fixture.game]);
  mocks.match.mockResolvedValue(fixture.raw);
  mocks.upsert.mockResolvedValue({ slug: 'riot-na1_1234' });
});

describe('durable tournament import processing', () => {
  it('imports verified games and completes only the claimed lease', async () => {
    expect(await processNextRiotMatch()).toBe(true);
    expect(mocks.indexes).toHaveBeenCalledOnce();
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionId: 'customrs',
        slug: 'riot-na1_1234',
      }),
    );
    expect(mocks.update).toHaveBeenCalledWith(
      'job-id',
      'customrs',
      expect.objectContaining({
        status: 'complete',
        gameSlug: 'riot-na1_1234',
        lockId: null,
      }),
      'lease-owner',
    );
  });
  it('keeps delayed Match-V5 results queued without saving incomplete stats', async () => {
    mocks.match.mockRejectedValueOnce(new RiotApiError(404));
    await processNextRiotMatch();
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.update.mock.calls[0][2]).toMatchObject({
      status: 'retrying',
      lockId: null,
    });
  });
  it('waits until Retry-After before retrying a throttled request', async () => {
    mocks.games.mockRejectedValueOnce(new RiotApiError(429, 120000));
    const before = Date.now();
    await processNextRiotMatch();
    expect(
      mocks.update.mock.calls[0][2].nextAttemptAt.getTime(),
    ).toBeGreaterThanOrEqual(before + 120000);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
  it('fails closed for unrelated games and never imports from stub mode', async () => {
    mocks.games.mockResolvedValueOnce([
      { ...tournamentFixture().game, shortCode: 'wrong-code' },
    ]);
    await processNextRiotMatch();
    expect(mocks.update.mock.calls[0][2].status).toBe('failed');
    expect(mocks.upsert).not.toHaveBeenCalled();
    vi.clearAllMocks();
    mocks.config.mode = 'stub';
    expect(await processNextRiotMatch()).toBe(false);
    expect(mocks.claim).not.toHaveBeenCalled();
  });
  it('does no work when another processor owns the available jobs', async () => {
    mocks.claim.mockResolvedValueOnce(null);
    expect(await processNextRiotMatch()).toBe(false);
    expect(mocks.games).not.toHaveBeenCalled();
  });
  it('reuses a persisted creation request without contacting Riot again', async () => {
    const teams = tournamentFixture().teams.map((t) => ({
      name: t.name,
      players: t.players.map(({ role, riotId }) => ({ role, riotId })),
    }));
    const requestHash = createHash('sha256')
      .update(JSON.stringify(teams))
      .digest('hex');
    const existing = {
      id: 'existing',
      code: 'NA-CODE',
      requestHash,
      mode: 'live',
    };
    mocks.reserve.mockResolvedValueOnce({ created: false, match: existing });
    expect(
      await createRiotTournamentMatch('customrs', 'admin', {
        requestId: 'same-request',
        teams,
      }),
    ).toBe(existing);
    expect(mocks.account).not.toHaveBeenCalled();
    expect(mocks.code).not.toHaveBeenCalled();
  });
});
