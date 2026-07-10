import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
  createPlaceholderLobbyPlayer,
  rankBucketOptions,
} from '$lib/utils/inhouse-draft';
import InhouseParticipantRow from './InhouseParticipantRow.svelte';

describe('InhouseParticipantRow', () => {
  it('renders placeholder lobby players as editable placeholders with active controls', async () => {
    const player = createPlaceholderLobbyPlayer(0);
    const screen = await render(InhouseParticipantRow, {
      props: {
        index: 0,
        player,
        canEdit: true,
        opggRegion: 'na',
        rankOptions: rankBucketOptions,
        onNameCommit: vi.fn(),
        onRemove: vi.fn(),
        onRoleChange: vi.fn(),
        onRankChange: vi.fn(),
      },
    });

    const nameInput =
      document.querySelector<HTMLInputElement>('#inhouse-player-0');
    expect(nameInput).toBeTruthy();
    expect(nameInput?.value).toBe('');
    expect(nameInput?.placeholder).toBe('Player 1');
    await expect
      .element(screen.getByRole('group', { name: 'Positions for Player 1' }))
      .toBeVisible();
    await expect
      .element(screen.getByRole('group', { name: 'Rank bucket for Player 1' }))
      .toBeVisible();

    const roleButtons = document.querySelectorAll<HTMLButtonElement>(
      '.inhouse-role-tiles button',
    );
    const rankButtons = document.querySelectorAll<HTMLButtonElement>(
      '.inhouse-rank-tiles button',
    );
    expect([...roleButtons].every((button) => !button.disabled)).toBe(true);
    expect([...rankButtons].every((button) => !button.disabled)).toBe(true);
  });
});
