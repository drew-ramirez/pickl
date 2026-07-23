import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PlayerLinkWarningModal from './PlayerLinkWarningModal.svelte';

describe('PlayerLinkWarningModal', () => {
  it('explains unlinked names and requires an intentional save', async () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const screen = await render(PlayerLinkWarningModal, {
      props: {
        open: true,
        kind: 'unlinked',
        players: ['Friendly Guest'],
        collectionId: 'summer',
        onClose,
        onConfirm,
      },
    });

    expect(screen.container.textContent).toContain(
      'Save match with unlinked players?',
    );
    expect(screen.container.textContent).toContain('Friendly Guest');
    const cancel =
      screen.container.querySelector<HTMLButtonElement>('[data-cancel]');
    await vi.waitFor(() => expect(document.activeElement).toBe(cancel));
    screen.container
      .querySelector<HTMLButtonElement>('button.ui-button--success')
      ?.click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('links failed imports to collection member management', async () => {
    const screen = await render(PlayerLinkWarningModal, {
      props: {
        open: true,
        kind: 'import-failed',
        players: ['Try Later#NA1'],
        collectionId: 'summer season',
        onClose: vi.fn(),
      },
    });

    expect(screen.container.textContent).toContain(
      'Match saved, but some players weren’t added',
    );
    expect(
      screen.container
        .querySelector<HTMLAnchorElement>('a')
        ?.getAttribute('href'),
    ).toBe('/summer%20season/admin/members');
  });
});
