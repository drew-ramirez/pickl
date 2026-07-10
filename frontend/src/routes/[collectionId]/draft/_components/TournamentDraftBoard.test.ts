import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { samplePlayers } from '$lib/testing/fixtures/esports';
import { createEmptyTeam } from '$lib/utils/teams';
import TournamentDraftBoard from './TournamentDraftBoard.svelte';

describe('TournamentDraftBoard', () => {
  it('shows default team names as placeholders while preserving custom team names', async () => {
    const defaultTeam = createEmptyTeam('Team 1', 'team-1');
    const customTeam = createEmptyTeam('Custom Team', 'team-2');

    await render(TournamentDraftBoard, {
      props: {
        teams: [defaultTeam, customTeam],
        players: [],
        playerPool: [],
        settings: { searchTerm: '' },
        canEdit: true,
        canSaveTournament: false,
        selectedRoles: [],
        selectedRanks: [],
        onAddTeam: vi.fn(),
        onRemoveLastTeam: vi.fn(),
        onRemoveTeam: vi.fn(),
        onRenameTeam: vi.fn(),
        onReset: vi.fn(),
        onSave: vi.fn(),
        onAssign: vi.fn(),
        onSearchChange: vi.fn(),
        onRoleChange: vi.fn(),
        onRankChange: vi.fn(),
        onDragStart: vi.fn(),
      },
    });

    const defaultName = document.querySelector<HTMLInputElement>(
      'input[placeholder="Team 1"]',
    );
    const customName = document.querySelector<HTMLInputElement>(
      'input[placeholder="Team 2"]',
    );

    expect(defaultName?.value).toBe('');
    expect(customName?.value).toBe('Custom Team');
    expect(document.body.textContent).not.toContain('Auto-Balance');
  });

  it('wires checkbox player pool filters to role and rank changes', async () => {
    const onRoleChange = vi.fn();
    const onRankChange = vi.fn();

    const screen = await render(TournamentDraftBoard, {
      props: {
        teams: [createEmptyTeam('Team 1', 'team-1')],
        players: [],
        playerPool: [],
        settings: { searchTerm: '' },
        canEdit: true,
        canSaveTournament: false,
        selectedRoles: ['Top'],
        selectedRanks: ['Master'],
        onAddTeam: vi.fn(),
        onRemoveLastTeam: vi.fn(),
        onRemoveTeam: vi.fn(),
        onRenameTeam: vi.fn(),
        onReset: vi.fn(),
        onSave: vi.fn(),
        onAssign: vi.fn(),
        onSearchChange: vi.fn(),
        onRoleChange,
        onRankChange,
        onDragStart: vi.fn(),
      },
    });

    const jungleCheckbox = document.querySelector<HTMLInputElement>(
      'input[aria-label="Role Jungle"]',
    );
    const grandmasterCheckbox = document.querySelector<HTMLInputElement>(
      'input[aria-label="Rank Grandmaster"]',
    );

    expect(jungleCheckbox).toBeTruthy();
    expect(grandmasterCheckbox).toBeTruthy();

    jungleCheckbox!.checked = true;
    jungleCheckbox!.dispatchEvent(new Event('change', { bubbles: true }));
    grandmasterCheckbox!.checked = true;
    grandmasterCheckbox!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(onRoleChange).toHaveBeenCalledWith(['Top', 'Jungle']);
    expect(onRankChange).toHaveBeenCalledWith(['Master', 'Grandmaster']);
    await expect
      .element(
        screen.getByRole('button', { name: 'Reset player pool filters' }),
      )
      .toBeVisible();
  });

  it('filters visible players by multiple roles or multiple ranks', async () => {
    await render(TournamentDraftBoard, {
      props: {
        teams: [createEmptyTeam('Team 1', 'team-1')],
        players: samplePlayers,
        playerPool: [],
        settings: { searchTerm: '' },
        canEdit: true,
        canSaveTournament: false,
        selectedRoles: ['Top', 'Jungle'],
        selectedRanks: [],
        onAddTeam: vi.fn(),
        onRemoveLastTeam: vi.fn(),
        onRemoveTeam: vi.fn(),
        onRenameTeam: vi.fn(),
        onReset: vi.fn(),
        onSave: vi.fn(),
        onAssign: vi.fn(),
        onSearchChange: vi.fn(),
        onRoleChange: vi.fn(),
        onRankChange: vi.fn(),
        onDragStart: vi.fn(),
      },
    });

    expect(document.body.textContent).toContain('RiverPath');
    expect(document.body.textContent).toContain('AnchorTop');
    expect(document.body.textContent).not.toContain('AstraMid');
  });

  it('filters visible players by multiple selected ranks', async () => {
    await render(TournamentDraftBoard, {
      props: {
        teams: [createEmptyTeam('Team 1', 'team-1')],
        players: samplePlayers,
        playerPool: [],
        settings: { searchTerm: '' },
        canEdit: true,
        canSaveTournament: false,
        selectedRoles: [],
        selectedRanks: ['Master', 'Grandmaster'],
        onAddTeam: vi.fn(),
        onRemoveLastTeam: vi.fn(),
        onRemoveTeam: vi.fn(),
        onRenameTeam: vi.fn(),
        onReset: vi.fn(),
        onSave: vi.fn(),
        onAssign: vi.fn(),
        onSearchChange: vi.fn(),
        onRoleChange: vi.fn(),
        onRankChange: vi.fn(),
        onDragStart: vi.fn(),
      },
    });

    expect(document.body.textContent).toContain('AstraMid');
    expect(document.body.textContent).toContain('RiverPath');
    expect(document.body.textContent).not.toContain('AnchorTop');
  });
});
