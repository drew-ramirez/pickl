import { describe, expect, it } from 'vitest';
import {
  createChampionAccumulator,
  createPlayerAccumulator,
  createTeamAccumulator,
} from '$lib/server/stats/compute-utils';
import { buildOverviewProjection } from '$lib/server/stats/builders/overview';
import {
  buildPlayerDetailsProjection,
  buildPlayerHighlightsProjection,
} from '$lib/server/stats/builders/players';
import { buildChampionProjections } from '$lib/server/stats/builders/champions';
import { buildTeamSummariesProjection } from '$lib/server/stats/builders/teams';
import { buildTimelineProjection } from '$lib/server/stats/builders/timeline';
import { buildSourceSummaryProjection } from '$lib/server/stats/builders/source-summary';
import type { LoadedGame } from '$lib/server/stats/types';

const game = (overrides: Partial<LoadedGame> = {}): LoadedGame => ({
  id: 'game-1',
  path: 'fixtures/game-1.json',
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
      team_gold_earned_display: 12000,
      kills_deaths_assists: [8, 2, 12],
      players: [],
    },
    {
      name: 'Red Side',
      team_gold_earned_display: 10000,
      kills_deaths_assists: [2, 8, 4],
      players: [],
    },
  ],
  ...overrides,
});

describe('stats projection builders', () => {
  it('builds overview metrics with stable labels and formatting', () => {
    expect(buildOverviewProjection(2, 2400, [2, 1], [6, 2])).toEqual([
      expect.objectContaining({ label: 'Games Played', value: '2' }),
      expect.objectContaining({ label: 'Average Game Length', value: '20:00' }),
      expect.objectContaining({ label: 'Average Team KDA', value: '1.5' }),
      expect.objectContaining({ label: 'Average Kill Spread', value: '4.0' }),
    ]);
  });

  it('builds player highlights and detailed rows from one accumulator', () => {
    const player = createPlayerAccumulator('Player One');
    player.teams.add('BS');
    player.games = 10;
    player.wins = 6;
    player.kills = 30;
    player.deaths = 10;
    player.assists = 50;
    player.totalDamageToChamps = 100_000;
    player.totalCs = 2_000;
    player.totalDurationSeconds = 12_000;
    player.damageShareSum = 2.5;
    player.damageShareSamples = 10;
    player.totalVisionScore = 200;
    player.totalWardsPlaced = 80;
    player.goldEarned = 120_000;
    player.championCounts.set('Ahri', 7);
    const accumulators = new Map([[player.name, player]]);

    expect(buildPlayerHighlightsProjection(accumulators)[0]).toMatchObject({
      name: 'Player One',
      games: 10,
      signature: 'Ahri',
      winRate: '60.0%',
    });
    expect(buildPlayerDetailsProjection(accumulators)[0]).toMatchObject({
      name: 'Player One',
      wins: 6,
      losses: 4,
      signatureChampion: 'Ahri',
    });
  });

  it('builds champion and team projections without repository state', () => {
    const champion = createChampionAccumulator('Ahri');
    champion.picks = 2;
    champion.wins = 1;
    champion.bans = 1;
    champion.kills = 8;
    champion.deaths = 2;
    champion.assists = 10;
    champion.totalDurationSeconds = 2400;
    champion.totalCs = 400;
    champion.totalDamageToChamps = 20_000;
    champion.totalGold = 24_000;
    const championResult = buildChampionProjections(
      new Map([['Ahri', champion]]),
      2,
      2,
    );
    expect(championResult.championAnalytics[0]).toMatchObject({
      champion: 'Ahri',
      games: 2,
      presence: '150.0%',
    });

    const team = createTeamAccumulator('Blue Side');
    team.games = 2;
    team.wins = 1;
    team.kills = 10;
    team.deaths = 8;
    team.assists = 20;
    team.gold = 40_000;
    team.totalDamageToChamps = 30_000;
    team.towers = 8;
    expect(
      buildTeamSummariesProjection(new Map([[team.name, team]]))[0],
    ).toMatchObject({
      name: 'Blue Side',
      record: '1-1',
      winRate: '50.0%',
    });
  });

  it('builds timeline and source summaries from loaded games', () => {
    const tournament = game({
      id: 'game-2',
      scope: 'tournament',
      tournamentId: 'cup',
      tournamentStageId: 'groups',
    });
    expect(buildTimelineProjection([game()])[0]).toMatchObject({
      code: '#GAME-1',
      games: 'Blue Side 8 - 2 Red Side',
      result: 'Blue Side',
      duration: '20:00',
    });
    expect(buildSourceSummaryProjection([game(), tournament], 'tcs')).toEqual({
      collectionId: 'tcs',
      pickupGames: 1,
      tournamentGames: 1,
      total: 2,
      tournamentsByStage: [
        { tournamentId: 'cup', stageId: 'groups', games: 1 },
      ],
    });
  });
});
