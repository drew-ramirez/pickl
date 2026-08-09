import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createDraftRowResolutions } from '../draft-review';
import type { DraftIdentityEnrichment, ScreenshotDraftResult } from '../types';
import ReviewMatchSection from './ReviewMatchSection.svelte';

const draft = {
  schema_version: 1,
  result_kind: 'screenshot_draft',
  meta: { winner_physical_team: 'team1' },
  orientation: { team1_side: null, status: 'unresolved', source: null },
  physical_teams: {
    team1: { bans: Array.from({ length: 5 }, () => ({ status: 'empty' })) },
    team2: { bans: Array.from({ length: 5 }, () => ({ status: 'empty' })) },
  },
  rows: (['team1', 'team2'] as const).flatMap((physicalTeam) =>
    Array.from({ length: 5 }, (_, slot) => ({
      row_id: `${physicalTeam}:${slot}`,
      physical_team: physicalTeam,
      slot,
      observed_name: {
        raw: `Player ${physicalTeam}-${slot}`,
        value: `Player ${physicalTeam}-${slot}`,
        normalized: `player ${physicalTeam}-${slot}`,
        confidence: slot === 0 ? 72 : 96,
        status: slot === 0 ? 'review' : 'accepted',
        bbox: [0, 0, 10, 100],
      },
      champion_match: { status: 'accepted', champion: 'Ahri' },
      scoreboard: { kda: '1/1/1' },
      stats_column: slot,
      stats_assignment: { status: 'accepted' },
      stats: { combat: { kda: '1/1/1' } },
    })),
  ),
  stats_assignment: { status: 'accepted' },
} as unknown as ScreenshotDraftResult;

const enrichment: DraftIdentityEnrichment = {
  byRowId: {},
  options: [
    {
      puuid: 'pending-one',
      riotId: 'Pending Player#NA1',
      gameName: 'Pending Player',
      tagLine: 'NA1',
      platformId: 'NA1',
      source: 'pending-match',
    },
  ],
};

describe('ReviewMatchSection', () => {
  it('renders accessible orientation choices, all rows, and full identity labels', async () => {
    const screen = await render(ReviewMatchSection, {
      props: {
        draft,
        resolutions: createDraftRowResolutions({ draft, enrichment }),
        enrichment,
        team1Side: null,
        assignmentConfirmed: true,
        collectionId: 'summer',
        parserJobId: 'job-1',
        championOptions: ['Ahri'],
        banResolutions: {
          team1: Array(5).fill(null),
          team2: Array(5).fill(null),
        },
      },
    });

    const radios = screen.container.querySelectorAll<HTMLInputElement>(
      'fieldset input[type="radio"][name="team1-side"]',
    );
    expect(radios).toHaveLength(2);
    expect(screen.container.querySelectorAll('details')).toHaveLength(10);
    expect(screen.container.querySelector('details')?.open).toBe(true);
    expect(
      screen.container.querySelectorAll('[data-evidence-crop="name"]'),
    ).toHaveLength(10);
    expect(screen.container.textContent).toContain('Pending Player#NA1');
    expect(
      screen.container
        .querySelector<HTMLAnchorElement>('a[target="_blank"]')
        ?.getAttribute('href'),
    ).toContain('/parse-jobs/job-1/files/0');
  });
});
