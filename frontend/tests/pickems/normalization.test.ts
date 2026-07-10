import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/mongo/client', () => ({ getDatabase: vi.fn() }));

import {
  mergePickems,
  normalizeUserPickems,
} from '../../src/lib/server/mongo/pickems/normalization';
import type {
  SaveUserPickemsInput,
  UserPickems,
} from '../../src/lib/types/pickems';

describe('Pick’Em normalization', () => {
  it('drops invalid collection and tournament records without changing valid picks', () => {
    const normalized = normalizeUserPickems([
      null,
      { collectionId: '', tournaments: [] },
      {
        collectionId: 'summer',
        tournaments: [
          { tournamentId: '', stages: [] },
          {
            tournamentId: 'cup',
            stages: [
              {
                stageId: 'groups',
                picks: [
                  {
                    bucketId: 'top',
                    slotId: 'first',
                    selectionIds: ['a'],
                    updatedAt: '2026-07-10T00:00:00.000Z',
                  },
                ],
                lastUpdatedAt: '2026-07-10T00:00:00.000Z',
              },
            ],
          },
        ],
      },
    ] as unknown as UserPickems);

    expect(normalized).toEqual([
      {
        collectionId: 'summer',
        tournaments: [
          {
            tournamentId: 'cup',
            stages: [
              {
                stageId: 'groups',
                picks: [
                  {
                    bucketId: 'top',
                    slotId: 'first',
                    selectionIds: ['a'],
                    updatedAt: '2026-07-10T00:00:00.000Z',
                  },
                ],
                lastUpdatedAt: '2026-07-10T00:00:00.000Z',
              },
            ],
          },
        ],
      },
    ]);
  });

  it('merges submitted sections while preserving unrelated tournaments and stages', () => {
    const existing: UserPickems = [
      {
        collectionId: 'summer',
        tournaments: [
          {
            tournamentId: 'cup',
            stages: [
              {
                stageId: 'playoffs',
                picks: [],
                lastUpdatedAt: 'old',
              },
            ],
          },
          { tournamentId: 'side-event', stages: [] },
        ],
      },
    ];
    const submission: SaveUserPickemsInput = {
      collectionId: 'summer',
      tournamentId: 'cup',
      stages: [
        {
          stageId: 'groups',
          picks: [
            {
              bucketId: ' top ',
              slotId: ' first ',
              selectionIds: [' alpha ', 'alpha', 'beta'],
            },
          ],
        },
      ],
      knockouts: {
        stageId: 'finals',
        picks: [{ matchId: 'final', teamId: 'blue' }],
      },
    };

    const merged = mergePickems(
      existing,
      submission,
      '2026-07-10T00:00:00.000Z',
    );

    expect(merged[0].tournaments.map((entry) => entry.tournamentId)).toEqual([
      'cup',
      'side-event',
    ]);
    expect(
      merged[0].tournaments[0].stages?.map((stage) => stage.stageId),
    ).toEqual(['playoffs', 'groups']);
    expect(merged[0].tournaments[0].stages?.[1].picks[0]).toMatchObject({
      bucketId: 'top',
      slotId: 'first',
      selectionIds: ['alpha', 'beta'],
      updatedAt: '2026-07-10T00:00:00.000Z',
    });
    expect(merged[0].tournaments[0].knockouts).toEqual({
      stageId: 'finals',
      picks: [
        {
          matchId: 'final',
          teamId: 'blue',
          updatedAt: '2026-07-10T00:00:00.000Z',
        },
      ],
      lastUpdatedAt: '2026-07-10T00:00:00.000Z',
    });
  });
});
