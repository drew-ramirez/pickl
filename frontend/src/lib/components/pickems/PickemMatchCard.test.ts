import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
  samplePickemMatch,
  samplePickemParticipants,
} from '$lib/testing/fixtures/esports';
import PickemMatchCard from './PickemMatchCard.svelte';

describe('PickemMatchCard', () => {
  it('renders match metadata, participants, and selected pick', async () => {
    const screen = await render(PickemMatchCard, {
      props: {
        match: samplePickemMatch,
        participants: samplePickemParticipants,
        selectedTeamId: 't1',
        locked: false,
      },
    });

    await expect.element(screen.getByText('Upper Semifinal')).toBeVisible();
    await expect.element(screen.getByText('BO3')).toBeVisible();
    await expect.element(screen.getByText('TEAM A')).toBeVisible();
    await expect.element(screen.getByLabelText('your pick')).toBeVisible();
  });
});
