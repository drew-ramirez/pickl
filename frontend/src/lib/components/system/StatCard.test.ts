import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import StatCard from './StatCard.svelte';

describe('StatCard', () => {
  it('renders the label, value, and delta text', async () => {
    const screen = await render(StatCard, {
      props: {
        label: 'Average game time',
        value: '31:42',
        deltaText: '+2:14',
        deltaKind: 'up',
      },
    });

    await expect.element(screen.getByText('Average game time')).toBeVisible();
    await expect.element(screen.getByText('31:42')).toBeVisible();
    await expect.element(screen.getByText('+2:14')).toBeVisible();
  });
});
