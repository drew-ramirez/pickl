import { describe, expect, it, vi } from 'vitest';
import {
  createParserJobPoller,
  getParserJob,
} from '../../src/routes/[collectionId]/upload/screenshot-import/parser-jobs-client';
import { normalizeParserResult } from '../../src/routes/[collectionId]/upload/screenshot-import/types';
import { addPendingIdentityOptions } from '../../src/lib/server/parser-identity-enrichment';
import { samePersistedParserDraft } from '../../src/routes/[collectionId]/upload/screenshot-import/storage';

describe('screenshot parser boundary', () => {
  it('restores row resolutions only for the same job and immutable draft', () => {
    const persisted = {
      schema_version: 1,
      result_kind: 'screenshot_draft',
      rows: [{ row_id: 'team1:0' }],
    };
    expect(
      samePersistedParserDraft({
        persistedJobId: 'job-1',
        persistedDraft: persisted,
        serverJobId: 'job-1',
        serverDraft: structuredClone(persisted),
      }),
    ).toBe(true);
    expect(
      samePersistedParserDraft({
        persistedJobId: 'job-1',
        persistedDraft: persisted,
        serverJobId: 'job-2',
        serverDraft: persisted,
      }),
    ).toBe(false);
    expect(
      samePersistedParserDraft({
        persistedJobId: 'job-1',
        persistedDraft: persisted,
        serverJobId: 'job-1',
        serverDraft: { ...persisted, schema_version: 2 },
      }),
    ).toBe(false);
  });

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

  it('validates ten stable physical draft rows and preserves unknown evidence', () => {
    const rows = ['team1', 'team2'].flatMap((physicalTeam) =>
      Array.from({ length: 5 }, (_, slot) => ({
        row_id: `${physicalTeam}:${slot}`,
        physical_team: physicalTeam,
        slot,
        observed_name: {
          raw: ` Player ${slot} `,
          value: `Player ${slot}`,
          normalized: `player ${slot}`,
          confidence: 95,
          status: 'accepted',
          bbox: [1, 2, 3, 4],
        },
        champion_match: null,
        scoreboard: { kda: '1/2/3', cs: 100, gold: 10000 },
        stats_column: slot,
        stats_assignment: { status: 'accepted' },
        stats: { combat: { kda: '1/2/3' } },
        futureEvidence: { kept: true },
      })),
    );
    const draft = normalizeParserResult({
      schema_version: 1,
      result_kind: 'screenshot_draft',
      meta: { winner_physical_team: 'team1' },
      orientation: { team1_side: null, status: 'unresolved', source: null },
      physical_teams: { team1: {}, team2: {} },
      rows,
      stats_assignment: { status: 'accepted' },
    });

    expect(draft?.result_kind).toBe('screenshot_draft');
    if (draft?.result_kind !== 'screenshot_draft') throw new Error('draft');
    expect(draft.rows[0].row_id).toBe('team1:0');
    expect(draft.rows[0].futureEvidence).toEqual({ kept: true });

    expect(
      normalizeParserResult({
        ...draft,
        rows: [...draft.rows.slice(0, 9), draft.rows[0]],
      }),
    ).toBeNull();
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
