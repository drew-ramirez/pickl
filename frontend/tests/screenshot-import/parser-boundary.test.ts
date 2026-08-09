import { describe, expect, it, vi } from 'vitest';
import {
  createParserJobPoller,
  getParserJob,
} from '../../src/routes/[collectionId]/upload/screenshot-import/parser-jobs-client';
import { normalizeParserResult } from '../../src/routes/[collectionId]/upload/screenshot-import/types';
import { addPendingIdentityOptions } from '../../src/lib/server/parser-identity-enrichment';

describe('screenshot parser boundary', () => {
  it('adds verified pending identities as manual-only, PUUID-deduplicated options', () => {
    const enrichment = addPendingIdentityOptions({ byRowId: {}, options: [] }, [
      {
        puuid: 'pending-one',
        riotId: 'Pending Player#NA1',
        gameName: 'Pending Player',
        tagLine: 'NA1',
        platformId: 'NA1',
      },
    ]);

    expect(enrichment.options).toEqual([
      expect.objectContaining({
        puuid: 'pending-one',
        source: 'pending-match',
      }),
    ]);
    expect(enrichment.byRowId).toEqual({});
  });

  it('normalizes parser output without discarding unrecognized JSON fields', () => {
    const result = normalizeParserResult({
      parserVersion: '2026.07',
      extra: { confidence: 0.98 },
      teams: [
        {
          name: 'Blue Side',
          experimentalTeamField: ['kept'],
          players: [
            {
              champion: 'Ahri',
              summoner: 'Blue Mid',
              combat: { kda: '3/1/5' },
              experimentalPlayerField: { source: 'ocr' },
            },
          ],
        },
      ],
    });

    expect(result?.extra).toEqual({ confidence: 0.98 });
    expect(result?.teams?.[0].experimentalTeamField).toEqual(['kept']);
    expect(result?.teams?.[0].players?.[0].experimentalPlayerField).toEqual({
      source: 'ocr',
    });
  });

  it('rejects non-JSON parser output before hydration', () => {
    expect(normalizeParserResult({ teams: [{ players: [new Date()] }] })).toBe(
      null,
    );
    expect(normalizeParserResult('not-an-object')).toBe(null);
  });

  it('normalizes parser job HTTP responses and their result payloads', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            jobId: 'job-1',
            status: 'succeeded',
            queuePosition: null,
            result: {
              unknownRootField: true,
              teams: [{ name: 'Blue Side', players: [] }],
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const response = await getParserJob('summer', 'job-1', {
      fetcher: fetcher as typeof fetch,
    });

    expect(response).toEqual({
      ok: true,
      data: expect.objectContaining({
        jobId: 'job-1',
        status: 'succeeded',
        result: expect.objectContaining({ unknownRootField: true }),
      }),
    });
    expect(fetcher).toHaveBeenCalledWith(
      '/api/collections/summer/parse-jobs/job-1',
    );
  });

  it('restarts and stops polling without leaving an older timer active', async () => {
    const callbacks = new Map<number, () => void>();
    const canceled: number[] = [];
    let nextTimer = 1;
    const poll = vi.fn().mockResolvedValue(undefined);
    const poller = createParserJobPoller({
      poll,
      schedule(callback) {
        const timer = nextTimer++;
        callbacks.set(timer, callback);
        return timer;
      },
      cancel(timer) {
        canceled.push(timer as number);
        callbacks.delete(timer as number);
      },
    });

    poller.start('job-1');
    poller.start('job-2');
    expect(canceled).toEqual([1]);

    callbacks.get(2)?.();
    await Promise.resolve();
    expect(poll).toHaveBeenCalledWith('job-2');

    poller.stop();
    expect(canceled).toEqual([1, 2]);
  });
});
