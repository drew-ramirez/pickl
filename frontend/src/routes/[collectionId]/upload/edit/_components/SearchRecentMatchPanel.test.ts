import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SearchRecentMatchPanel from './SearchRecentMatchPanel.svelte';

describe('SearchRecentMatchPanel', () => {
  it('renders recent matches and calls load callback', async () => {
    const onLoad = vi.fn();
    const screen = await render(SearchRecentMatchPanel, {
      props: {
        filters: [],
        playerSuggestions: [],
        teamSuggestions: [],
        championSuggestions: [],
        scopeSuggestions: ['inhouse'],
        fromDate: '',
        toDate: '',
        suggestions: [],
        recent: [{ id: 'game-1', label: 'Blue vs Red' }],
        onFilterInput: vi.fn(),
        onFiltersChange: vi.fn(),
        onFromDateChange: vi.fn(),
        onToDateChange: vi.fn(),
        onApplyDates: vi.fn(),
        onLoad,
      },
    });

    await expect.element(screen.getByText('Edit Matches')).toBeVisible();
    await expect.element(screen.getByText('Blue vs Red')).toBeVisible();

    document
      .querySelector<HTMLButtonElement>('button.ui-button--ghost')
      ?.click();
    expect(onLoad).toHaveBeenCalledWith('game-1');
  });
});
