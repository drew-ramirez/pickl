import { describe, expect, it } from 'vitest';
import { createCollectionPlayerIdentityResolver } from '../../src/lib/server/collection-players/identity-resolver';
import {
  hasResolvedStatsName,
  resolveStatsPlayerIdentity,
} from '../../src/lib/server/stats/player-identity';
import type { CollectionPlayerDocument } from '../../src/lib/types/collection-player';

const player = (puuid: string, riotId: string): CollectionPlayerDocument => {
  const [gameName, tagLine] = riotId.split('#');
  return {
    collectionId: 'summer',
    puuid,
    riotId,
    gameName,
    tagLine,
    platformId: 'NA1',
    accountRegion: 'americas',
  };
};

describe('stats player identity', () => {
  it('keeps duplicate game names distinct by PUUID and prefers current Riot IDs', () => {
    const resolver = createCollectionPlayerIdentityResolver([
      player('one', 'Shared#1111'),
      player('two', 'Shared#2222'),
    ]);
    const first = resolveStatsPlayerIdentity(
      {
        summoner: 'Shared',
        identity: {
          puuid: 'one',
          riotId: 'Old Shared#0000',
          gameName: 'Old Shared',
          tagLine: '0000',
          platformId: 'NA1',
        },
      },
      resolver,
    );
    const second = resolveStatsPlayerIdentity(
      {
        summoner: 'Shared',
        identity: {
          puuid: 'two',
          riotId: 'Shared#2222',
          gameName: 'Shared',
          tagLine: '2222',
          platformId: 'NA1',
        },
      },
      resolver,
    );

    expect(first).toEqual({ key: 'puuid:one', displayName: 'Shared#1111' });
    expect(second).toEqual({ key: 'puuid:two', displayName: 'Shared#2222' });
  });

  it('keeps the legacy alias fallback when no snapshot exists', () => {
    const resolver = createCollectionPlayerIdentityResolver([
      player('one', 'Current#NA1'),
    ]);
    resolver.players[0].localAliases = [
      {
        name: 'Legacy',
        normalizedName: 'legacy',
        addedAt: new Date(),
      },
    ];
    const withAliases = createCollectionPlayerIdentityResolver(
      resolver.players,
    );
    expect(
      resolveStatsPlayerIdentity({ summoner: 'Legacy' }, withAliases),
    ).toEqual({ key: 'puuid:one', displayName: 'Current#NA1' });
  });

  it('accumulates casing and whitespace variants without merging different names', () => {
    expect(
      resolveStatsPlayerIdentity({ summoner: ' CrazyMojo ' }, null).key,
    ).toBe(resolveStatsPlayerIdentity({ summoner: 'crazymojo' }, null).key);
    expect(
      resolveStatsPlayerIdentity({ summoner: 'smøkingQuacc' }, null).key,
    ).not.toBe(
      resolveStatsPlayerIdentity({ summoner: 'smokingQuacc' }, null).key,
    );
    expect(
      resolveStatsPlayerIdentity({ summoner: '凯文 卡斯兰娜' }, null).key,
    ).toBe('name:凯文 卡斯兰娜');
  });

  it('excludes placeholders, truncated names, and pending OCR rows', () => {
    for (const summoner of [
      '',
      'unreviewed-red-side-3',
      'Unknown Summoner',
      '在黑暗中徘徊的狗…',
    ]) {
      expect(hasResolvedStatsName({ summoner })).toBe(false);
    }
    expect(
      hasResolvedStatsName({
        summoner: 'Eee meow',
        nameReviewStatus: 'pending_review',
      }),
    ).toBe(false);
    expect(
      hasResolvedStatsName({ summoner: 'sushi', nameReviewStatus: 'reviewed' }),
    ).toBe(true);
  });
});
