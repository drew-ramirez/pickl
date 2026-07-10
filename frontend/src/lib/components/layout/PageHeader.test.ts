import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PageHeader from './PageHeader.svelte';

describe('PageHeader', () => {
  it('renders the page title, description, and status', async () => {
    const screen = await render(PageHeader, {
      props: {
        title: 'TCS Invitational',
        description: 'Tournament operations dashboard',
        status: { label: 'Live', tone: 'success' },
      },
    });

    await expect
      .element(screen.getByRole('heading', { name: 'TCS Invitational' }))
      .toBeVisible();
    await expect
      .element(screen.getByText('Tournament operations dashboard'))
      .toBeVisible();
    await expect.element(screen.getByText('Live')).toBeVisible();
  });
});
