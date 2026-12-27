import { describe, expect, it } from 'vitest';
import {
  applyBulkReviewResolutions,
  NO_BAN_RESOLUTION,
  reviewFieldKey,
  validateBulkReviewResolutions,
  type BulkReviewCandidatePayload,
  type BulkReviewResolutions,
  type BulkReviewSlot,
} from '../../src/lib/domain/bulk-import-review';

const payload: BulkReviewCandidatePayload = {
  slug: 'game-1',
  collectionId: 'TiewhyTCS',
  meta: { date: '2025-10-15' },
  teams: [
    {
      name: 'Blue Side',
      bans: ['Ahri', null, 'Ashe', 'Jax', 'Lulu'],
      players: [{ summoner: 'unreviewed-blue-side-1', champion: 'UNKNOWN' }],
    },
    {
      name: 'Red Side',
      bans: ['Garen', 'Lux', 'Nami', null, 'Zed'],
      players: [{ summoner: 'Known Player', champion: 'Viego' }],
    },
  ],
};

const reviewSlots: BulkReviewSlot[] = [
  { kind: 'ban', side: 'Blue Side', slot: 1 },
  { kind: 'ban', side: 'Red Side', slot: 3 },
  {
    kind: 'player',
    side: 'Blue Side',
    slot: 0,
    reviewName: true,
    reviewChampion: true,
  },
];

const resolutions: BulkReviewResolutions = {
  bans: {
    [reviewFieldKey(reviewSlots[0])]: 'Diana',
    [reviewFieldKey(reviewSlots[1])]: NO_BAN_RESOLUTION,
  },
  players: {
    [reviewFieldKey(reviewSlots[2])]: {
      summoner: 'Tree Otter',
      champion: 'Camille',
    },
  },
};

describe('bulk review resolutions', () => {
  it('never accepts placeholders as confirmed names', () => {
    const unresolved = structuredClone(resolutions);
    unresolved.players[reviewFieldKey(reviewSlots[2])].summoner =
      'unreviewed-blue-side-1';
    expect(() =>
      applyBulkReviewResolutions(payload, reviewSlots, unresolved),
    ).toThrow('Confirm');
  });

  it('rejects duplicate names after case normalization', () => {
    const duplicate = structuredClone(resolutions);
    duplicate.players[reviewFieldKey(reviewSlots[2])].summoner = 'known player';
    expect(() =>
      applyBulkReviewResolutions(payload, reviewSlots, duplicate),
    ).toThrow('two rows');
  });

  it('projects only reviewed fields into the analyzed candidate payload', () => {
    const result = applyBulkReviewResolutions(
      payload,
      reviewSlots,
      resolutions,
    );

    expect(result.teams[0]?.bans).toEqual([
      'Ahri',
      'Diana',
      'Ashe',
      'Jax',
      'Lulu',
    ]);
    expect(result.teams[1]?.bans).toEqual([
      'Garen',
      'Lux',
      'Nami',
      null,
      'Zed',
    ]);
    expect(result.teams[0]?.players?.[0]).toMatchObject({
      summoner: 'Tree Otter',
      champion: 'Camille',
    });
    expect(payload.teams[0]?.bans?.[1]).toBeNull();
  });

  it('requires every flagged field while allowing an explicit no-ban', () => {
    expect(validateBulkReviewResolutions(reviewSlots, resolutions)).toEqual([]);
    expect(
      validateBulkReviewResolutions(reviewSlots, {
        bans: { [reviewFieldKey(reviewSlots[1])]: NO_BAN_RESOLUTION },
        players: {
          [reviewFieldKey(reviewSlots[2])]: {
            summoner: ' ',
            champion: 'Camille',
          },
        },
      }),
    ).toEqual([
      'Choose a result for Blue Side ban 2.',
      'Confirm the Blue Side player 1 name.',
    ]);
  });
});
