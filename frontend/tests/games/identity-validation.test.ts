import { describe, expect, it } from 'vitest';
import {
  GameIdentityValidationError,
  canonicalizeGamePlayerIdentities,
} from '../../src/lib/server/game-identity-validation';
import type { CollectionPlayerDocument } from '../../src/lib/types/collection-player';

const collectionPlayer: CollectionPlayerDocument = {
  collectionId: 'summer',
  puuid: 'known-puuid',
  riotId: 'Current Name#NA1',
  gameName: 'Current Name',
  tagLine: 'NA1',
  platformId: 'NA1',
  accountRegion: 'americas',
};

describe('saved game identity validation', () => {
  it('canonicalizes client snapshots from collection identities', () => {
    const teams = canonicalizeGamePlayerIdentities({
      collectionPlayers: [collectionPlayer],
      teams: [
        {
          players: [
            {
              summoner: 'stale',
              identity: {
                puuid: 'known-puuid',
                riotId: 'Client Supplied#BAD',
              },
            },
          ],
        },
      ],
    }) as Array<{ players: Array<Record<string, unknown>> }>;

    expect(teams[0].players[0].identity).toEqual({
      puuid: 'known-puuid',
      riotId: 'Current Name#NA1',
      gameName: 'Current Name',
      tagLine: 'NA1',
      platformId: 'NA1',
    });
  });

  it('supports verified pending identities and rejects unknown or duplicate PUUIDs', () => {
    const pending = {
      puuid: 'pending-puuid',
      riotId: 'Pending#NA1',
      gameName: 'Pending',
      tagLine: 'NA1',
      platformId: 'NA1' as const,
      accountRegion: 'americas' as const,
      profileIconId: 1,
    };
    expect(
      canonicalizeGamePlayerIdentities({
        collectionPlayers: [],
        pendingIdentities: [pending],
        teams: [{ players: [{ identity: { puuid: 'pending-puuid' } }] }],
      }),
    ).toMatchObject([{ players: [{ identity: { riotId: 'Pending#NA1' } }] }]);

    expect(() =>
      canonicalizeGamePlayerIdentities({
        collectionPlayers: [collectionPlayer],
        teams: [{ players: [{ identity: { puuid: 'unknown' } }] }],
      }),
    ).toThrow(GameIdentityValidationError);
    expect(() =>
      canonicalizeGamePlayerIdentities({
        collectionPlayers: [collectionPlayer],
        teams: [
          {
            players: [
              { identity: { puuid: 'known-puuid' } },
              { identity: { puuid: 'known-puuid' } },
            ],
          },
        ],
      }),
    ).toThrow(/same PUUID/);
  });
});
