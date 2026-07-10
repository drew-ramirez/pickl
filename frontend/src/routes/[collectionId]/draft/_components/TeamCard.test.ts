import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { tick } from 'svelte';
import { sampleDraftTeam, samplePlayers } from '$lib/testing/fixtures/esports';
import TeamCard from './TeamCard.svelte';

describe('TeamCard', () => {
  it('renders assigned players and empty slots', async () => {
    const screen = await render(TeamCard, {
      props: {
        team: sampleDraftTeam,
        readOnly: true,
        assign: vi.fn(),
        compact: false,
      },
    });

    await expect
      .element(screen.getByRole('combobox', { name: 'Middle player slot' }))
      .toHaveValue('AstraMid #NA1');
    await expect
      .element(screen.getByRole('combobox', { name: 'Jungle player slot' }))
      .toHaveValue('RiverPath #NA1');
    await expect
      .element(screen.getByRole('combobox', { name: 'Bot player slot' }))
      .toHaveValue('');
  });

  it('shows player suggestions while typing into an empty slot', async () => {
    await render(TeamCard, {
      props: {
        team: sampleDraftTeam,
        readOnly: false,
        assign: vi.fn(),
        compact: false,
        suggestions: samplePlayers,
      },
    });

    const botSlot = document.querySelector<HTMLInputElement>(
      'input[aria-label="Bot player slot"]',
    );
    expect(botSlot).toBeTruthy();

    botSlot?.focus();
    await tick();
    expect(document.querySelector('[role="listbox"]')).toBeNull();

    botSlot!.value = 'A';
    botSlot?.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await tick();

    await expect
      .element(document.querySelector<HTMLElement>('[role="listbox"]'))
      .toBeVisible();
    await expect
      .element(document.querySelector<HTMLElement>('button span'))
      .toHaveTextContent('AstraMid');

    botSlot!.value = 'River';
    botSlot?.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await tick();

    await expect
      .element(document.querySelector<HTMLElement>('button span'))
      .toHaveTextContent('RiverPath');
  });

  it('assigns an exact Riot ID while typing so the pool can remove it immediately', async () => {
    const assign = vi.fn();
    await render(TeamCard, {
      props: {
        team: sampleDraftTeam,
        readOnly: false,
        assign,
        compact: false,
        suggestions: samplePlayers,
      },
    });

    const botSlot = document.querySelector<HTMLInputElement>(
      'input[aria-label="Bot player slot"]',
    );
    expect(botSlot).toBeTruthy();

    botSlot!.value = 'AstraMid #NA1';
    botSlot?.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await tick();

    expect(assign).toHaveBeenCalledWith('Bot', samplePlayers[0]);
  });
});
