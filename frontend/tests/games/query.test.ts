import { describe, expect, it } from 'vitest';
import {
  buildGameFilter,
  buildGameSearchPipeline,
  buildGameSearchFilter,
  normalizeSearchLimit,
  normalizeSearchTokens,
} from '../../src/lib/server/mongo/games/query';

describe('game query helpers', () => {
  it('builds collection and tournament-scoped filters consistently', () => {
    expect(
      buildGameFilter('tcs', {
        scope: 'tournament',
        tournamentId: 'worlds',
        tournamentStageId: 'finals',
      }),
    ).toEqual({
      $and: [
        { collectionId: 'tcs' },
        { scope: 'tournament' },
        { tournamentId: 'worlds' },
        { tournamentStageId: 'finals' },
      ],
    });
  });

  it('normalizes search tokens and limits', () => {
    expect(
      normalizeSearchTokens([' Ahri ', 'ahri', '', null, ' Garen ']),
    ).toEqual(['ahri', 'garen']);
    expect(normalizeSearchLimit('500')).toBe(25);
    expect(normalizeSearchLimit('0')).toBe(1);
    expect(normalizeSearchLimit('bad')).toBe(10);
  });

  it('builds a scoped Mongo-backed search filter without broad all-game reads', () => {
    expect(
      buildGameSearchFilter({
        collectionId: 'summer',
        query: 'final',
        players: ['Drew'],
        champions: ['Ahri'],
        teams: ['Blue'],
        scopes: ['pickup'],
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).toEqual({
      $and: [
        { collectionId: 'summer' },
        {
          $or: [
            { slug: { $regex: 'final', $options: 'i' } },
            { leagueName: { $regex: 'final', $options: 'i' } },
            { tournamentName: { $regex: 'final', $options: 'i' } },
            { tags: { $regex: 'final', $options: 'i' } },
            { notes: { $regex: 'final', $options: 'i' } },
            { 'meta.date': { $regex: 'final', $options: 'i' } },
            { 'meta.game_id': { $regex: 'final', $options: 'i' } },
            { 'teams.name': { $regex: 'final', $options: 'i' } },
            { 'teams.displayName': { $regex: 'final', $options: 'i' } },
            { 'teams.shortName': { $regex: 'final', $options: 'i' } },
            { 'teams.players.summoner': { $regex: 'final', $options: 'i' } },
            {
              'teams.players.identity.riotId': {
                $regex: 'final',
                $options: 'i',
              },
            },
            {
              'teams.players.identity.gameName': {
                $regex: 'final',
                $options: 'i',
              },
            },
            { 'teams.players.champion': { $regex: 'final', $options: 'i' } },
          ],
        },
        {
          $or: [
            { 'teams.players.summoner': { $regex: 'drew', $options: 'i' } },
            {
              'teams.players.identity.riotId': {
                $regex: 'drew',
                $options: 'i',
              },
            },
            {
              'teams.players.identity.gameName': {
                $regex: 'drew',
                $options: 'i',
              },
            },
            { 'teams.players.identity.puuid': 'Drew' },
          ],
        },
        { 'teams.players.champion': { $regex: 'ahri', $options: 'i' } },
        {
          $or: [
            { 'teams.name': { $regex: 'blue', $options: 'i' } },
            { 'teams.displayName': { $regex: 'blue', $options: 'i' } },
            { 'teams.shortName': { $regex: 'blue', $options: 'i' } },
          ],
        },
        { scope: 'pickup' },
        { 'meta.date': { $gte: '2026-01-01', $lte: '2026-12-31' } },
      ],
    });
  });

  it('builds an Atlas Search pipeline with exact filters and bounded results', () => {
    expect(
      buildGameSearchPipeline(
        {
          collectionId: 'summer',
          query: 'final',
          players: ['Drew'],
          scopes: ['pickup'],
          from: '2026-01-01',
          to: '2026-12-31',
          limit: 5,
        },
        { projection: { slug: 1, collectionId: 1 } },
      ),
    ).toEqual([
      {
        $search: {
          index: 'games_search',
          compound: {
            must: [
              {
                text: {
                  query: 'final',
                  path: [
                    'slug',
                    'leagueName',
                    'tournamentName',
                    'notes',
                    'tags',
                    'meta.date',
                    'meta.game_id',
                    'meta.scope',
                    'teams.name',
                    'teams.displayName',
                    'teams.shortName',
                    'teams.players.summoner',
                    'teams.players.identity.riotId',
                    'teams.players.identity.gameName',
                    'teams.players.champion',
                  ],
                  fuzzy: { maxEdits: 1, prefixLength: 2 },
                },
              },
              {
                compound: {
                  should: [
                    {
                      text: {
                        query: 'drew',
                        path: [
                          'teams.players.summoner',
                          'teams.players.identity.riotId',
                          'teams.players.identity.gameName',
                        ],
                        fuzzy: { maxEdits: 1, prefixLength: 2 },
                      },
                    },
                    {
                      equals: {
                        path: 'teams.players.identity.puuid',
                        value: 'Drew',
                      },
                    },
                  ],
                  minimumShouldMatch: 1,
                },
              },
            ],
            filter: [
              { equals: { path: 'collectionId', value: 'summer' } },
              { equals: { path: 'scope', value: 'pickup' } },
            ],
          },
        },
      },
      {
        $match: {
          $and: [
            { collectionId: 'summer' },
            { 'meta.date': { $gte: '2026-01-01', $lte: '2026-12-31' } },
          ],
        },
      },
      {
        $sort: {
          score: { $meta: 'searchScore' },
          'meta.date': -1,
          createdAt: -1,
          _id: -1,
        },
      },
      { $limit: 5 },
      {
        $project: { slug: 1, collectionId: 1, score: { $meta: 'searchScore' } },
      },
    ]);
  });

  it('preserves PUUID casing for exact identity search', () => {
    const pipeline = buildGameSearchPipeline({
      collectionId: 'summer',
      players: [' PuUiD-Case '],
    });
    expect(pipeline[0]).toMatchObject({
      $search: {
        compound: {
          must: [
            {
              compound: {
                should: expect.arrayContaining([
                  {
                    equals: {
                      path: 'teams.players.identity.puuid',
                      value: 'PuUiD-Case',
                    },
                  },
                ]),
              },
            },
          ],
        },
      },
    });
  });
});
