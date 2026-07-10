import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/redis', () => ({
  redisAvailable: false,
  redisGet: vi.fn(),
  redisMGet: vi.fn(),
  redisIncrement: vi.fn(),
  redisKey: (...parts: Array<string | number | boolean | null | undefined>) =>
    parts
      .filter((part) => part !== null && part !== undefined)
      .map(String)
      .join(':'),
  logCache: vi.fn(),
}));

import {
  bumpCacheDomainVersion,
  createVersionKey,
  createVersionedRedisKey,
  getCacheDomainVersions,
  getCacheDomainVersion,
  normalizeCachePart,
  normalizeScopeKey,
} from '$lib/server/cache';

describe('cache helpers', () => {
  it('normalizes empty and undefined stats scopes to the same all scope', () => {
    expect(normalizeScopeKey()).toBe('all');
    expect(normalizeScopeKey({})).toBe('all');
    expect(normalizeScopeKey({ scope: undefined, tournamentId: null })).toBe(
      'all',
    );
  });

  it('builds stable normalized scope keys for scoped cache entries', () => {
    expect(
      normalizeScopeKey({
        scope: 'tournament',
        tournamentId: ' Summer Cup ',
        tournamentStageId: ' Finals ',
      }),
    ).toBe('scope=tournament|tournament=summer~20cup|stage=finals');
    expect(normalizeCachePart('A:B C')).toBe('a~3ab~20c');
  });

  it('creates versioned domain keys and safely falls back without Redis', async () => {
    expect(createVersionKey('games', 'TCS')).toBe('cache:version:games:tcs');
    expect(createVersionedRedisKey('stats', 4, 'TCS', 'all', 'full')).toBe(
      'cache:stats:v4:tcs:all:full',
    );
    await expect(getCacheDomainVersion('games', ['tcs'])).resolves.toBe(0);
    await expect(
      getCacheDomainVersions([
        { domain: 'games', scopeParts: ['tcs'] },
        { domain: 'pickems', scopeParts: ['tcs', 'cup'] },
      ]),
    ).resolves.toEqual([0, 0]);
    await expect(bumpCacheDomainVersion('games', ['tcs'])).resolves.toBe(0);
  });
});
