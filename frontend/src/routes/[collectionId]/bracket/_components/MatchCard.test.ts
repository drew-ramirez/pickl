import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { sampleMatch } from '$lib/testing/fixtures/esports';
import MatchCard from './MatchCard.svelte';

describe('MatchCard', () => {
  it('renders resolved teams and series length', async () => {
    const screen = await render(MatchCard, {
      props: {
        match: sampleMatch,
        editable: false,
      },
    });

    await expect.element(screen.getByText('TEAM A')).toBeVisible();
    await expect.element(screen.getByText('TEAM B')).toBeVisible();
    await expect.element(screen.getByText('Best of 3')).toBeVisible();
  });
});
