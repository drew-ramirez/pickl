import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { samplePlayers } from '$lib/testing/fixtures/esports';
import PlayerCard from './PlayerCard.svelte';

describe('PlayerCard', () => {
  it('renders player identity, rank, and roles', async () => {
    const screen = await render(PlayerCard, {
      props: {
        player: samplePlayers[0],
        readOnly: true,
      },
    });

    await expect
      .element(screen.getByRole('heading', { name: 'AstraMid' }))
      .toBeVisible();
    await expect.element(screen.getByText('AstraMid#NA1')).toBeVisible();
    await expect.element(screen.getByText('Primary / Middle')).toBeVisible();
    await expect.element(screen.getByText('Peak Master')).toBeVisible();
  });
});
