import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Notice from './Notice.svelte';

describe('Notice', () => {
  it('applies its tone, accessible role, title, and class passthrough', async () => {
    const screen = await render(Notice, {
      props: {
        tone: 'warning',
        title: 'Draft incomplete',
        role: 'status',
        class: 'test-notice',
      },
    });

    const notice = screen.container.querySelector('[role="status"]');
    expect(notice).toBeTruthy();
    expect(notice?.classList.contains('notice--warning')).toBe(true);
    expect(notice?.classList.contains('test-notice')).toBe(true);
    expect(notice?.textContent).toContain('Draft incomplete');
  });
});
