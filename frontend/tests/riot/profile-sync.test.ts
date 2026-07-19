import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
  env: { RIOT_API_KEY: 'test-riot-key' },
}));

import {
  currentRankFromLeagueEntries,
  resolveRiotProfileByRiotId,
} from '$lib/server/riot/profile-sync';

describe('Riot profile rank sync', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prefers solo queue and falls back to flex for the current rank', () => {
    expect(
      currentRankFromLeagueEntries([
        { queueType: 'RANKED_FLEX_SR', tier: 'MASTER', rank: 'I' },
        { queueType: 'RANKED_SOLO_5x5', tier: 'DIAMOND', rank: 'II' },
      ]),
    ).toBe('Diamond');
    expect(
      currentRankFromLeagueEntries([
        { queueType: 'RANKED_FLEX_SR', tier: 'EMERALD', rank: 'I' },
      ]),
    ).toBe('Emerald');
    expect(currentRankFromLeagueEntries([])).toBe('Unranked');
  });

  it('resolves account, icon, and current rank in one profile result', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          puuid: 'puuid-1',
          gameName: 'tiewhy',
          tagLine: '000',
        }),
      )
      .mockResolvedValueOnce(Response.json({ profileIconId: 123 }))
      .mockResolvedValueOnce(
        Response.json([
          { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'I' },
        ]),
      );

    await expect(
      resolveRiotProfileByRiotId({
        gameName: 'tiewhy',
        tagLine: '000',
        platformId: 'NA1',
      }),
    ).resolves.toMatchObject({
      puuid: 'puuid-1',
      currentRank: 'Gold',
      currentRankResolved: true,
    });
    expect(fetchMock.mock.calls[2]?.[0]).toContain(
      '/lol/league/v4/entries/by-puuid/puuid-1',
    );
  });

  it('keeps identity resolution usable when the rank request fails', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          puuid: 'puuid-1',
          gameName: 'Player',
          tagLine: 'NA1',
        }),
      )
      .mockResolvedValueOnce(Response.json({ profileIconId: 123 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));

    await expect(
      resolveRiotProfileByRiotId({
        gameName: 'Player',
        tagLine: 'NA1',
        platformId: 'NA1',
      }),
    ).resolves.toMatchObject({
      puuid: 'puuid-1',
      currentRank: null,
      currentRankResolved: false,
    });
  });
});
