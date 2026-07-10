import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redisGet: vi.fn(),
  redisMGet: vi.fn(),
  redisIncrement: vi.fn(),
}));

vi.mock('$lib/server/redis', () => ({
  redisAvailable: true,
  redisGet: mocks.redisGet,
  redisMGet: mocks.redisMGet,
  redisIncrement: mocks.redisIncrement,
  redisKey: (...parts: Array<string | number | boolean | null | undefined>) =>
    parts
      .filter((part) => part !== null && part !== undefined)
      .map(String)
      .join(':'),
  logCache: vi.fn(),
}));

import {
  bumpCacheDomainVersion,
  clearCacheVersionMemoForTests,
  getCacheDomainVersion,
  getCacheDomainVersions,
} from '$lib/server/cache';

describe('cache version memoization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCacheVersionMemoForTests();
    process.env.CACHE_VERSION_MEMO_TTL_MS = '1000';
  });

  afterEach(() => {
    delete process.env.CACHE_VERSION_MEMO_TTL_MS;
    clearCacheVersionMemoForTests();
  });

  it('memoizes repeated single version reads inside the ttl window', async () => {
    mocks.redisGet.mockResolvedValue('4');

    await expect(getCacheDomainVersion('games', ['tcs'])).resolves.toBe(4);
    await expect(getCacheDomainVersion('games', ['tcs'])).resolves.toBe(4);

    expect(mocks.redisGet).toHaveBeenCalledOnce();
  });

  it('batches missing version reads and reuses them for later batch calls', async () => {
    mocks.redisMGet.mockResolvedValue(['7', '8']);

    await expect(
      getCacheDomainVersions([
        { domain: 'games', scopeParts: ['tcs'] },
        { domain: 'pickems', scopeParts: ['tcs', 'cup'] },
      ]),
    ).resolves.toEqual([7, 8]);
    await expect(
      getCacheDomainVersions([
        { domain: 'games', scopeParts: ['tcs'] },
        { domain: 'pickems', scopeParts: ['tcs', 'cup'] },
      ]),
    ).resolves.toEqual([7, 8]);

    expect(mocks.redisMGet).toHaveBeenCalledOnce();
  });

  it('updates the local memo after bumping a version', async () => {
    mocks.redisIncrement.mockResolvedValue(12);

    await expect(bumpCacheDomainVersion('games', ['tcs'])).resolves.toBe(12);
    await expect(getCacheDomainVersion('games', ['tcs'])).resolves.toBe(12);

    expect(mocks.redisGet).not.toHaveBeenCalled();
  });
});
