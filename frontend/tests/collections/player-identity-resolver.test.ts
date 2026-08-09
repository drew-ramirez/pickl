import { describe, expect, it } from 'vitest';
import { createCollectionPlayerIdentityResolver } from '../../src/lib/server/collection-players/identity-resolver';
import type { CollectionPlayerDocument } from '../../src/lib/types/collection-player';

const player = (
  overrides: Partial<CollectionPlayerDocument>,
): CollectionPlayerDocument => ({
  collectionId: 'summer',
  puuid: 'puuid-tree-otter',
  riotId: 'Tree Otter#3500',
  gameName: 'Tree Otter',
  tagLine: '3500',
  platformId: 'NA1',
  accountRegion: 'americas',
  profileIconId: 42,
  peakRank: 'Challenger',
  primaryRole: 'Jungle',
  secondaryRole: 'Top',
  ...overrides,
});

describe('collection player identity resolver', () => {
  it('resolves explicit local aliases to the current Riot identity', () => {
    const resolver = createCollectionPlayerIdentityResolver([
      player({
        localAliases: [
          {
            name: 'ABC',
            normalizedName: 'abc',
            addedAt: new Date('2026-07-01T00:00:00.000Z'),
            source: 'manual-link',
          },
        ],
      }),
    ]);

    expect(resolver.resolve('ABC')).toMatchObject({
      key: 'puuid-tree-otter',
      displayName: 'Tree Otter#3500',
      puuid: 'puuid-tree-otter',
    });
    expect(resolver.matchesPlayer('Tree Otter#3500')).toBe(true);
  });

  it('does not guess duplicate game names without an explicit alias', () => {
    const resolver = createCollectionPlayerIdentityResolver([
      player({
        puuid: 'one',
        riotId: 'Shared#1111',
        gameName: 'Shared',
        tagLine: '1111',
      }),
      player({
        puuid: 'two',
        riotId: 'Shared#2222',
        gameName: 'Shared',
        tagLine: '2222',
      }),
    ]);

    expect(resolver.resolve('Shared')).toBeNull();
    expect(resolver.resolve('Shared#1111')).toMatchObject({ puuid: 'one' });
    expect(resolver.lookup('Shared')).toMatchObject({
      status: 'ambiguous',
      candidates: [{ puuid: 'one' }, { puuid: 'two' }],
    });
    expect(resolver.lookup('Missing')).toEqual({ status: 'missing' });
    expect(resolver.lookup('Shared#1111')).toMatchObject({
      status: 'resolved',
      identity: { puuid: 'one' },
    });
  });

  it('treats a local alias shared by two PUUIDs as ambiguous', () => {
    const sharedAlias = {
      name: 'Drew',
      normalizedName: 'drew',
      addedAt: new Date('2026-07-01T00:00:00.000Z'),
    };
    const resolver = createCollectionPlayerIdentityResolver([
      player({ puuid: 'one', localAliases: [sharedAlias] }),
      player({
        puuid: 'two',
        riotId: 'Other#2222',
        gameName: 'Other',
        tagLine: '2222',
        localAliases: [sharedAlias],
      }),
    ]);

    expect(resolver.resolve('Drew')).toBeNull();
    expect(resolver.resolve('Other#2222')).toMatchObject({ puuid: 'two' });
    expect(resolver.lookup('Drew')).toMatchObject({
      status: 'ambiguous',
      candidates: [{ puuid: 'one' }, { puuid: 'two' }],
    });
    expect(resolver.lookupPuuid('two')).toMatchObject({ puuid: 'two' });
  });
});
