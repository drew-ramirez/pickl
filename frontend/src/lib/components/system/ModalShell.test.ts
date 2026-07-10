import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ModalShell from './ModalShell.svelte';

describe('ModalShell', () => {
  it('labels the dialog uniquely, focuses it, closes on Escape, and restores focus', async () => {
    const onClose = vi.fn();
    const trigger = document.createElement('button');
    trigger.textContent = 'Open dialog';
    document.body.append(trigger);
    trigger.focus();

    const screen = await render(ModalShell, {
      props: {
        open: true,
        title: 'Confirm publish',
        description: 'Publishing locks the current bracket seed order.',
        onClose,
      },
    });

    const dialog = screen.container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.textContent).toContain('Confirm publish');
    const titleId = dialog?.getAttribute('aria-labelledby');
    const descriptionId = dialog?.getAttribute('aria-describedby');
    expect(titleId).toBeTruthy();
    expect(descriptionId).toBeTruthy();
    expect(
      screen.container.querySelector(`#${titleId}`)?.textContent,
    ).toContain('Confirm publish');

    const closeButton = screen.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Close"]',
    );
    await vi.waitFor(() => expect(document.activeElement).toBe(closeButton));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await screen.rerender({
      open: false,
      title: 'Confirm publish',
      description: 'Publishing locks the current bracket seed order.',
      onClose,
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));

    trigger.remove();
  });
});
