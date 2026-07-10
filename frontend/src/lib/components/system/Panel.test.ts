import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Panel from './Panel.svelte';

describe('Panel', () => {
  it('renders title and description', async () => {
    const screen = await render(Panel, {
      props: {
        title: 'Draft Queue',
        description: 'Live roster construction',
      },
    });

    await expect.element(screen.getByText('Draft Queue')).toBeVisible();
    await expect
      .element(screen.getByText('Live roster construction'))
      .toBeVisible();
  });
});
