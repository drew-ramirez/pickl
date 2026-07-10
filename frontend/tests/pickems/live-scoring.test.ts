import { describe, expect, it } from 'vitest';
import {
  scoreQuestionByLeaders,
  scoreSingleAnswer,
  getDefaultWeights,
} from '../../src/lib/utils/pickems-live-scoring';

describe('scoreSingleAnswer', () => {
  it('applies weights for top 5 and zero beyond', () => {
    const leaders = ['a', 'b', 'c', 'd', 'e', 'f'];
    const points = 50;
    const result = scoreSingleAnswer('b', leaders, points);
    expect(result.rank).toBe(2);
    expect(result.weight).toBe(getDefaultWeights()[1]);
    expect(result.score).toBe(points * getDefaultWeights()[1]);

    const miss = scoreSingleAnswer('z', leaders, points);
    expect(miss.score).toBe(0);
    expect(miss.rank).toBe(null);
  });
});

describe('scoreQuestionByLeaders mappings', () => {
  const status: any = {
    champions: {
      mostPicked: [{ id: 'ahri' }, { id: 'zed' }],
      mostBanned: [{ id: 'zed' }, { id: 'leesin' }],
      highestWinrate: [{ id: 'lulu' }],
      lowestWinrate: [{ id: 'garen' }],
      mostKills: [{ id: 'zed' }],
    },
    players: {
      killsSingle: [{ id: 'player1' }],
      assistsSingle: [{ id: 'playerA' }],
      highestKda: [{ id: 'playerK' }],
      mostUniqueChamps: [{ id: 'playerU' }],
      pentakills: [{ id: 'playerP' }],
      firstBloods: [{ id: 'playerF' }],
      objectiveDamageSingle: [{ id: 'playerO' }],
      totalDamageSingle: [{ id: 'playerD' }],
      wardsDestroyed: [{ id: 'playerW' }],
      goldSingle: [{ id: 'playerG' }],
    },
    teams: {
      objectives: [{ id: 'teamObj' }],
      mostKills: [{ id: 'teamKills' }],
      uniqueChamps: [{ id: 'teamUniq' }],
      longestGame: [{ id: 'teamLong' }],
      shortestGame: [{ id: 'teamShort' }],
      towers: [{ id: 'teamT' }],
    },
    event: {
      pentakills: [{ id: 'total', value: 3 }],
      sideWins: [
        { id: 'Blue Side', label: 'Blue Side' },
        { id: 'Red Side', label: 'Red Side' },
      ],
      sideDragons: [{ id: 'Blue Side', label: 'Blue Side' }],
      longestGame: [{ id: 'g1', label: '35:00 - 39:59', value: '35:10' }],
      towers: [{ id: 'total', value: 180 }],
    },
  };

  it('scores champion-most-banned from mostBanned leaderboard', () => {
    const res = scoreQuestionByLeaders(
      'champion-most-banned',
      'champions',
      'zed',
      50,
      status,
    );
    expect(res.score).toBe(50);
    expect(res.rank).toBe(1);
  });

  it('scores highest winrate mapping', () => {
    const res = scoreQuestionByLeaders(
      'champion-highest-winrate',
      'champions',
      'lulu',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('scores player-most-assists-single-game mapping', () => {
    const res = scoreQuestionByLeaders(
      'player-most-assists-single-game',
      'players',
      'playerA',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('scores team-most-objectives mapping', () => {
    const res = scoreQuestionByLeaders(
      'team-most-objectives',
      'teams',
      'teamObj',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('scores event-total-pentakills bucket', () => {
    const res = scoreQuestionByLeaders(
      'event-total-pentakills',
      'event',
      '3-4',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('scores event-total-towers bucket', () => {
    const res = scoreQuestionByLeaders(
      'event-total-towers',
      'event',
      '180-189',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('scores event-side-more-wins with side mapping', () => {
    const res = scoreQuestionByLeaders(
      'event-side-more-wins',
      'event',
      'blue',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('fallbacks to mostPicked for unknown champion question', () => {
    const res = scoreQuestionByLeaders(
      'unknown-champ',
      'champions',
      'ahri',
      50,
      status,
    );
    expect(res.score).toBe(50);
  });

  it('accepts status entries emitted by leaderboard builders', () => {
    const realStatus: any = {
      champions: {
        mostPicked: [{ championId: 'Ahri' }],
      },
      players: {
        killsSingle: [{ playerId: 'Player One' }],
      },
      teams: {
        mostKills: [{ teamId: 'Blue Side' }],
      },
    };

    expect(
      scoreQuestionByLeaders(
        'champion-most-picked',
        'champions',
        'Ahri',
        50,
        realStatus,
      ).score,
    ).toBe(50);
    expect(
      scoreQuestionByLeaders(
        'player-most-kills-single-game',
        'players',
        'Player One',
        50,
        realStatus,
      ).score,
    ).toBe(50);
    expect(
      scoreQuestionByLeaders(
        'team-most-kills',
        'teams',
        'Blue Side',
        50,
        realStatus,
      ).score,
    ).toBe(50);
  });
});
