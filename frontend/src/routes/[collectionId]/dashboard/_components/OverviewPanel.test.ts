import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import OverviewPanel from './OverviewPanel.svelte';

describe('OverviewPanel', () => {
  it('renders collection overview metrics', async () => {
    const screen = await render(OverviewPanel, {
      props: {
        collectionName: 'TCS Summer',
        overviewMetrics: [
          {
            label: 'Win Rate',
            value: '60%',
            change: '+5%',
            accent: 'blue',
            description: 'Across imported games',
          },
        ],
      },
    });

    await expect.element(screen.getByText('TCS Summer Overview')).toBeVisible();
    await expect.element(screen.getByText('Win Rate')).toBeVisible();
    await expect.element(screen.getByText('60%')).toBeVisible();
  });
});
