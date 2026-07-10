import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SpotlightCard from './SpotlightCard.svelte';

describe('SpotlightCard', () => {
  it('renders its hierarchy and semantic tone', async () => {
    const screen = await render(SpotlightCard, {
      props: {
        label: 'Best KDA',
        value: '5.4',
        title: 'Player One',
        detail: '12 games',
        tone: 'accent',
      },
    });

    const card = screen.container.querySelector('article');
    expect(card?.classList.contains('spotlight-card--accent')).toBe(true);
    expect(card?.textContent).toContain('Best KDA');
    expect(card?.textContent).toContain('Player One');
    expect(card?.textContent).toContain('12 games');
  });
});
