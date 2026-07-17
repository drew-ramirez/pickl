import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../../src/routes/assets/riot/[...asset]/+server';

type RiotAssetEvent = Parameters<typeof GET>[0];

const eventFor = (asset: string, fetcher: typeof fetch): RiotAssetEvent =>
  ({
    params: { asset },
    fetch: fetcher,
  }) as RiotAssetEvent;

describe('Riot asset proxy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('streams successful images with resilient CDN cache headers', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(Uint8Array.from([1, 2, 3]), {
        status: 200,
        headers: {
          'content-type': 'image/png',
          etag: '"riot-icon"',
        },
      }),
    );

    const response = await GET(
      eventFor('champion/ahri/square', fetcher as typeof fetch),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('etag')).toBe('"riot-icon"');
    expect(response.headers.get('cloudflare-cdn-cache-control')).toContain(
      'stale-if-error=2592000',
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      Uint8Array.from([1, 2, 3]),
    );
  });

  it.each([
    { upstreamStatus: 404, mappedStatus: 404 },
    { upstreamStatus: 503, mappedStatus: 502 },
  ])(
    'logs and maps upstream $upstreamStatus responses',
    async ({ upstreamStatus, mappedStatus }) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const fetcher = vi
        .fn()
        .mockResolvedValue(new Response(null, { status: upstreamStatus }));

      await expect(
        GET(eventFor('champion/ahri/square', fetcher as typeof fetch)),
      ).rejects.toMatchObject({ status: mappedStatus });

      expect(warn).toHaveBeenCalledWith(
        '[riot-assets] upstream request failed',
        expect.objectContaining({
          asset: 'champion/ahri/square',
          upstreamHost: 'cdn.communitydragon.org',
          failure: 'upstream_status',
          upstreamStatus,
          mappedStatus,
          durationMs: expect.any(Number),
        }),
      );
    },
  );

  it('aborts and logs an upstream timeout', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetcher = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );

    const expectation = expect(
      GET(eventFor('profile-icon/29', fetcher as typeof fetch)),
    ).rejects.toMatchObject({ status: 504 });

    await vi.advanceTimersByTimeAsync(6_000);
    await expectation;

    expect(warn).toHaveBeenCalledWith(
      '[riot-assets] upstream request failed',
      expect.objectContaining({
        asset: 'profile-icon/29',
        upstreamHost: 'raw.communitydragon.org',
        failure: 'timeout',
        upstreamStatus: null,
        mappedStatus: 504,
        durationMs: 6_000,
      }),
    );
  });
});
