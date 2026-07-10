import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redisGet: vi.fn(),
  redisMGet: vi.fn(),
  redisSet: vi.fn(),
  getStatsSnapshot: vi.fn(),
  saveStatsSnapshot: vi.fn(),
  loadGames: vi.fn(),
}));

const {
  redisGet,
  redisMGet,
  redisSet,
  getStatsSnapshot,
  saveStatsSnapshot,
  loadGames,
} = mocks;

vi.mock('$lib/server/redis', () => ({
  redisAvailable: true,
  redisGet: mocks.redisGet,
  redisMGet: mocks.redisMGet,
  redisSet: mocks.redisSet,
  redisIncrement: vi.fn(),
  redisKey: (...parts: Array<string | number | boolean | null | undefined>) =>
    parts
      .filter((part) => part !== null && part !== undefined)
      .map(String)
      .join(':'),
  logCache: vi.fn(),
}));

vi.mock('$lib/server/mongo/client', () => ({
  hasMongoConfiguration: () => false,
}));

vi.mock('$lib/server/mongo/games/repository', () => ({
  listPickupSeasonCounts: vi.fn(),
}));

vi.mock('$lib/server/mongo/stats/snapshots-repository', () => ({
  getStatsSnapshot: mocks.getStatsSnapshot,
  saveStatsSnapshot: mocks.saveStatsSnapshot,
}));

vi.mock('$lib/server/stats/loaders', () => ({
  loadGames: mocks.loadGames,
  sortGames: (games: unknown[]) => games,
}));

import { clearCacheVersionMemoForTests } from '$lib/server/cache';
import { invalidateStatsCache, loadStats } from '$lib/server/stats-aggregator';
import type { LoadedGame, StatsPageData } from '$lib/server/stats/types';

function cachedStats(totalGames: number): StatsPageData {
  return {
    overviewMetrics: [],
    teamSummaries: [],
    playerHighlights: [],
    championAnalytics: [],
    championDetails: [],
    playerDetails: [],
    matchTimeline: [],
    totalGames,
    lastUpdated: null,
    pickupSeasons: [],
  };
}

function loadedGame(): LoadedGame {
  return {
    id: 'game-1',
    path: 'fixture/game-1.json',
    collectionId: 'tcs',
    scope: 'pickup',
    tournamentId: null,
    tournamentStageId: null,
    meta: {
      result: 'Blue Side',
      map: "Summoner's Rift",
      queue: 'Custom',
      game_time: '20:00',
      date: '2026-01-01',
      game_id: 'game-1',
    },
    durationSeconds: 1200,
    players: [],
    teams: [
      {
        name: 'Blue Side',
        kills_deaths_assists: [1, 0, 1],
        team_gold_earned_display: 12000,
        players: [
          {
            summoner: 'Player One',
            champion: 'Ahri',
            combat: { kda: '1/0/1' },
            damage_dealt: {
              total_to_champions: 1000,
              total_damage_to_objectives: 50,
            },
            income_and_minions: {
              gold_earned: 6000,
              minions_killed: 100,
              neutral_minions_killed: 0,
            },
            vision: { vision_score: 10, wards_placed: 2 },
            misc: { towers_destroyed: 1 },
          },
        ],
      },
      {
        name: 'Red Side',
        kills_deaths_assists: [0, 1, 0],
        team_gold_earned_display: 10000,
        players: [
          {
            summoner: 'Player Two',
            champion: 'Garen',
            combat: { kda: '0/1/0' },
            damage_dealt: {
              total_to_champions: 800,
              total_damage_to_objectives: 20,
            },
            income_and_minions: {
              gold_earned: 5000,
              minions_killed: 90,
              neutral_minions_killed: 0,
            },
            vision: { vision_score: 8, wards_placed: 1 },
            misc: { towers_destroyed: 0 },
          },
        ],
      },
    ],
  };
}

describe('stats cache behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    invalidateStatsCache();
    clearCacheVersionMemoForTests();
    redisSet.mockResolvedValue(true);
    redisMGet.mockResolvedValue([]);
    saveStatsSnapshot.mockResolvedValue(undefined);
    loadGames.mockResolvedValue([loadedGame()]);
  });

  it('forceRecompute bypasses stale Redis and Mongo snapshots', async () => {
    redisGet.mockImplementation(async (key: string) =>
      key.includes(':version:') ? 2 : cachedStats(99),
    );
    getStatsSnapshot.mockResolvedValue({
      data: cachedStats(88),
      expiresAt: new Date(Date.now() + 60_000),
    });

    const result = await loadStats('tcs', {}, { forceRecompute: true });

    expect(result.totalGames).toBe(1);
    expect(loadGames).toHaveBeenCalledOnce();
    expect(getStatsSnapshot).not.toHaveBeenCalled();
    expect(
      redisGet.mock.calls.some(([key]) => String(key).includes(':stats:')),
    ).toBe(false);
  });

  it('preserves representative full stats output through the facade', async () => {
    redisGet.mockResolvedValue(null);
    getStatsSnapshot.mockResolvedValue(null);

    const result = await loadStats('tcs', {}, { forceRecompute: true });

    expect(result.overviewMetrics[0]).toMatchObject({
      label: 'Games Played',
      value: '1',
    });
    expect(result.teamSummaries[0]).toMatchObject({
      name: 'Blue Side',
      record: '1-0',
    });
    expect(result.playerDetails[0]).toMatchObject({
      name: 'Player One',
      wins: 1,
      signatureChampion: 'Ahri',
    });
    expect(result.championDetails[0]).toMatchObject({
      champion: 'Ahri',
      picks: 1,
      wins: 1,
    });
    expect(result.matchTimeline[0]).toMatchObject({
      code: '#GAME-1',
      result: 'Blue Side',
    });
    expect(result.sourceSummary).toEqual({
      collectionId: 'tcs',
      pickupGames: 1,
      tournamentGames: 0,
      total: 1,
      tournamentsByStage: [],
    });
  });

  it('uses Redis for partial section stats', async () => {
    redisMGet.mockResolvedValue([7, 7]);
    redisGet.mockImplementation(async (key: string) => {
      if (key.includes(':version:')) return 7;
      if (key.includes(':stats:') && key.includes('sections~3aplayers')) {
        return cachedStats(12);
      }
      return null;
    });

    const result = await loadStats('tcs', {}, { sections: ['players'] });

    expect(result.totalGames).toBe(12);
    expect(loadGames).not.toHaveBeenCalled();
    expect(getStatsSnapshot).not.toHaveBeenCalled();
  });

  it('uses versioned Mongo snapshots for partial section stats after Redis misses', async () => {
    redisMGet.mockResolvedValue([9, 9]);
    redisGet.mockImplementation(async (key: string) => {
      if (key.includes(':version:')) return 9;
      return null;
    });
    getStatsSnapshot.mockResolvedValue({
      data: cachedStats(21),
      expiresAt: new Date(Date.now() + 60_000),
    });

    const result = await loadStats('tcs', {}, { sections: ['players'] });

    expect(result.totalGames).toBe(21);
    expect(loadGames).not.toHaveBeenCalled();
    expect(getStatsSnapshot).toHaveBeenCalledWith(
      'tcs',
      'scope=all|section=sections~3aplayers|version=9.9',
    );
  });

  it('saves computed partial section stats to versioned Mongo snapshots', async () => {
    redisMGet.mockResolvedValue([11, 11]);
    redisGet.mockImplementation(async (key: string) => {
      if (key.includes(':version:')) return 11;
      return null;
    });
    getStatsSnapshot.mockResolvedValue(null);

    const result = await loadStats('tcs', {}, { sections: ['players'] });

    expect(result.totalGames).toBe(1);
    expect(saveStatsSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        collectionId: 'tcs',
        scopeKey: 'scope=all|section=sections~3aplayers|version=11.11',
      }),
    );
  });
});
