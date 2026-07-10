import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const createIndexes = vi.fn();
  const usersFindOne = vi.fn();
  const usersUpdateOne = vi.fn();
  const submissionsFindOne = vi.fn();
  const submissionsUpdateOne = vi.fn();
  const submissionsToArray = vi.fn();
  const submissionsFind = vi.fn(() => ({ toArray: submissionsToArray }));
  const standingsUpdateOne = vi.fn();
  const standingsToArray = vi.fn();
  const standingsSort = vi.fn(() => ({ toArray: standingsToArray }));
  const standingsFind = vi.fn(() => ({ sort: standingsSort }));

  const collections: Record<string, unknown> = {
    users: {
      createIndexes,
      findOne: usersFindOne,
      updateOne: usersUpdateOne,
    },
    pickem_submissions: {
      createIndexes,
      findOne: submissionsFindOne,
      updateOne: submissionsUpdateOne,
      find: submissionsFind,
    },
    pickem_standings: {
      createIndexes,
      updateOne: standingsUpdateOne,
      find: standingsFind,
    },
    pickem_templates: {
      createIndexes,
    },
  };

  return {
    createIndexes,
    usersFindOne,
    usersUpdateOne,
    submissionsFindOne,
    submissionsUpdateOne,
    submissionsFind,
    submissionsToArray,
    standingsUpdateOne,
    standingsFind,
    standingsSort,
    standingsToArray,
    getDatabase: vi.fn(async () => ({
      collection: vi.fn((name: string) => collections[name]),
    })),
    bumpCacheDomainVersionLater: vi.fn(),
  };
});

vi.mock('$env/dynamic/private', () => ({
  env: {},
}));

vi.mock('$lib/server/mongo/client', () => ({
  getDatabase: mocks.getDatabase,
}));

vi.mock('$lib/server/cache', () => ({
  bumpCacheDomainVersionLater: mocks.bumpCacheDomainVersionLater,
}));

import {
  getUserTournamentPickems,
  listPickemStandings,
  saveUserPickems,
} from '$lib/server/mongo/pickems/repository';

describe('pickems repository submissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createIndexes.mockResolvedValue([]);
    mocks.usersFindOne.mockResolvedValue({
      userId: 'u1',
      username: 'player-one',
      globalName: 'Player One',
      discriminator: null,
      avatar: null,
    });
    mocks.submissionsFindOne.mockResolvedValue(null);
    mocks.submissionsUpdateOne.mockResolvedValue({ acknowledged: true });
    mocks.standingsUpdateOne.mockResolvedValue({ acknowledged: true });
    mocks.submissionsToArray.mockResolvedValue([]);
    mocks.standingsToArray.mockResolvedValue([]);
  });

  it('saves one submission per collection tournament user without mutating user pickems', async () => {
    const result = await saveUserPickems('u1', {
      collectionId: 'TiewhyTCS',
      tournamentId: 'cup',
      crystalBall: {
        version: 2,
        answers: [{ questionId: 'winner', answerIds: ['blue'] }],
      },
    });

    expect(mocks.usersUpdateOne).not.toHaveBeenCalled();
    expect(mocks.submissionsUpdateOne.mock.calls[0][0]).toEqual({
      collectionId: 'TiewhyTCS',
      tournamentId: 'cup',
      userId: 'u1',
    });
    expect(
      mocks.submissionsUpdateOne.mock.calls[0][1].$set.submission,
    ).toMatchObject({
      tournamentId: 'cup',
      crystalBall: {
        version: 2,
        answers: [{ questionId: 'winner', answerIds: ['blue'] }],
      },
    });
    expect(mocks.standingsUpdateOne.mock.calls[0][1].$set).toMatchObject({
      collectionId: 'TiewhyTCS',
      tournamentId: 'cup',
      userId: 'u1',
      username: 'player-one',
      displayName: 'Player One',
      totalPoints: 0,
      crystalPoints: 0,
      stagePoints: 0,
      answersSubmitted: 1,
    });
    expect(mocks.bumpCacheDomainVersionLater).toHaveBeenCalledWith('pickems', [
      'tiewhytcs',
      'cup',
    ]);
    expect(result[0].collectionId).toBe('TiewhyTCS');
    expect(result[0].tournaments[0].tournamentId).toBe('cup');
  });

  it('reads a user tournament submission from pickem_submissions', async () => {
    const submission = {
      tournamentId: 'cup',
      crystalBall: {
        version: 1,
        lastUpdatedAt: '2026-01-01T00:00:00.000Z',
        answers: [],
      },
    };
    mocks.submissionsFindOne.mockResolvedValueOnce({ submission });

    await expect(
      getUserTournamentPickems('TiewhyTCS', 'cup', 'u1'),
    ).resolves.toEqual(submission);
    expect(mocks.submissionsFindOne).toHaveBeenCalledWith({
      collectionId: 'TiewhyTCS',
      tournamentId: 'cup',
      userId: 'u1',
    });
  });

  it('lists materialized standings in score order and attaches answer details when requested', async () => {
    mocks.standingsToArray.mockResolvedValueOnce([
      {
        userId: 'u2',
        username: 'two',
        displayName: 'Two',
        discriminator: null,
        avatar: null,
        totalPoints: 12,
        crystalPoints: 5,
        stagePoints: 7,
        answersSubmitted: 2,
        stagePicksSubmitted: 3,
        lastUpdatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      {
        userId: 'u1',
        username: 'one',
        displayName: 'One',
        discriminator: null,
        avatar: null,
        totalPoints: 10,
        crystalPoints: 4,
        stagePoints: 6,
        answersSubmitted: 1,
        stagePicksSubmitted: 2,
        lastUpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    mocks.submissionsToArray.mockResolvedValueOnce([
      {
        userId: 'u2',
        submission: {
          crystalBall: {
            answers: [
              { questionId: 'winner', answerIds: ['red'], updatedAt: 'now' },
            ],
          },
        },
      },
    ]);

    const result = await listPickemStandings('TiewhyTCS', 'cup', {
      includeAnswers: true,
    });

    expect(mocks.standingsSort).toHaveBeenCalledWith({
      totalPoints: -1,
      crystalPoints: -1,
      lastUpdatedAt: 1,
      userId: 1,
    });
    expect(result[0]).toMatchObject({
      userId: 'u2',
      totalPoints: 12,
      lastUpdatedAt: '2026-01-02T00:00:00.000Z',
      crystalBallAnswers: [
        { questionId: 'winner', answerIds: ['red'], updatedAt: 'now' },
      ],
    });
    expect(result[1].crystalBallAnswers).toEqual([]);
  });
});
