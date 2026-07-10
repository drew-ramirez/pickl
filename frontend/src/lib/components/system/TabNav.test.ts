import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TabNav from './TabNav.svelte';

describe('TabNav', () => {
  it('marks the active link as the current page', async () => {
    const screen = await render(TabNav, {
      props: {
        items: [
          { label: 'Overview', href: '#overview', active: true },
          { label: 'Players', href: '#players' },
        ],
      },
    });

    await expect
      .element(screen.getByRole('link', { name: 'Overview' }))
      .toHaveAttribute('aria-current', 'page');
    await expect
      .element(screen.getByRole('link', { name: 'Players' }))
      .toBeVisible();
  });

  it('removes disabled links from the keyboard tab order', async () => {
    const screen = await render(TabNav, {
      props: {
        items: [
          {
            label: 'Champions',
            href: '#champions',
            disabled: true,
          },
        ],
      },
    });

    const link = screen.container.querySelector<HTMLAnchorElement>('a');
    expect(link?.getAttribute('aria-disabled')).toBe('true');
    expect(link?.getAttribute('tabindex')).toBe('-1');
  });
});
