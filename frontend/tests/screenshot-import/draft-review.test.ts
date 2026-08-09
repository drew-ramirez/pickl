import { describe, expect, it } from 'vitest';
import {
  createDraftRowResolutions,
  pendingParticipantIssues,
  projectScreenshotDraft,
  swapDraftPlacements,
} from '../../src/routes/[collectionId]/upload/screenshot-import/draft-review';
import type {
  DraftIdentityEnrichment,
  ScreenshotDraftResult,
} from '../../src/routes/[collectionId]/upload/screenshot-import/types';

const draft = {
  schema_version: 1,
  result_kind: 'screenshot_draft',
  meta: {
    map: "Summoner's Rift",
    queue: 'Custom',
    winner_physical_team: 'team1',
  },
  orientation: { team1_side: null, status: 'unresolved', source: null },
  physical_teams: {
    team1: {
      totals: { kda: [10, 5, 20], gold: 50000 },
      objectives_from_scoreboard_order: [1, 2, 3, 4, 5, 6],
      bans: [{ status: 'accepted', champion: 'Ahri' }],
    },
    team2: {
      totals: { kda: [5, 10, 10], gold: 45000 },
      objectives_from_scoreboard_order: [6, 5, 4, 3, 2, 1],
      bans: [{ status: 'empty', champion: null }],
    },
  },
  rows: ['team1', 'team2'].flatMap((physicalTeam) =>
    Array.from({ length: 5 }, (_, slot) => ({
      row_id: `${physicalTeam}:${slot}`,
      physical_team: physicalTeam,
      slot,
      observed_name: {
        raw: `${physicalTeam}-${slot}`,
        value: `${physicalTeam}-${slot}`,
        normalized: `${physicalTeam}-${slot}`,
        confidence: 95,
        status: 'accepted',
        bbox: [0, 0, 1, 1],
      },
      champion_match: {
        status: 'accepted',
        champion: slot === 0 ? 'Ahri' : 'Garen',
      },
      scoreboard: { kda: '1/1/1' },
      stats_column: slot,
      stats_assignment: { status: 'accepted' },
      stats: { combat: { kda: '1/1/1' }, marker: `${physicalTeam}-${slot}` },
    })),
  ),
  stats_assignment: { status: 'accepted' },
} as unknown as ScreenshotDraftResult;

const enrichment: DraftIdentityEnrichment = {
  byRowId: {
    'team1:0': {
      status: 'resolved',
      candidates: [],
      suggestedPuuid: 'puuid-1',
    },
  },
  options: [
    {
      puuid: 'puuid-1',
      riotId: 'Tree Otter#3500',
      gameName: 'Tree Otter',
      tagLine: '3500',
      platformId: 'NA1',
    },
  ],
};

describe('screenshot draft review projection', () => {
  it('projects Team 1 as Blue without recomputing row stats', () => {
    const resolutions = createDraftRowResolutions({ draft, enrichment });
    const result = projectScreenshotDraft({
      draft,
      resolutions,
      team1Side: 'Blue Side',
      enrichment,
    });

    expect(result.meta?.result).toBe('Blue Side');
    expect(result.teams?.[0].objectives_from_scoreboard_order).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(result.teams?.[0].players?.[0]).toMatchObject({
      marker: 'team1-0',
      summoner: 'Tree Otter#3500',
      identity: { puuid: 'puuid-1', platformId: 'NA1' },
    });
  });

  it('projects Team 1 as Red and keeps stats attached through swaps', () => {
    let resolutions = createDraftRowResolutions({ draft });
    resolutions = swapDraftPlacements(resolutions, 'team1:0', 'team2:0');
    const result = projectScreenshotDraft({
      draft,
      resolutions,
      team1Side: 'Red Side',
    });

    expect(result.meta?.result).toBe('Red Side');
    expect(result.teams?.[0].objectives_from_scoreboard_order).toEqual([
      6, 5, 4, 3, 2, 1,
    ]);
    expect(result.teams?.[0].players?.[0].marker).toBe('team1-0');
    expect(result.teams?.[1].players?.[0].marker).toBe('team2-0');
  });

  it('preserves an explicit no-ban resolution over accepted vision evidence', () => {
    const resolutions = createDraftRowResolutions({ draft });
    const result = projectScreenshotDraft({
      draft,
      resolutions,
      team1Side: 'Blue Side',
      banResolutions: {
        team1: [null, undefined, undefined, undefined, undefined],
      },
    });

    expect(result.teams?.[0].bans?.[0]).toBeNull();
  });

  it('reports pending participants that are missing or on the wrong chosen side', () => {
    const resolutions = createDraftRowResolutions({ draft, enrichment });
    const issues = pendingParticipantIssues({
      resolutions,
      team1Side: 'Blue Side',
      pendingTeams: [
        {
          side: 'blue',
          players: [
            {
              puuid: 'missing',
              displayName: 'Missing Player',
              riotId: 'Missing#1',
            },
          ],
        },
        {
          side: 'red',
          players: [
            {
              puuid: 'puuid-1',
              displayName: 'Tree Otter',
              riotId: 'Tree Otter#3500',
            },
          ],
        },
      ],
    });

    expect(issues).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Missing#1'),
        expect.stringContaining('Tree Otter'),
      ]),
    );
  });
});
