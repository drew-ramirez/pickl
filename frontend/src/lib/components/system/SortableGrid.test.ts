import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SortableGrid from './SortableGrid.svelte';

type Row = { name: string; games: number };

const rows: Row[] = [
  { name: 'Briar', games: 4 },
  { name: 'Ahri', games: 8 },
];

const columns = [
  { key: 'name' as const, label: 'Player' },
  { key: 'games' as const, label: 'Games', align: 'right' as const },
];

describe('SortableGrid', () => {
  it('sorts generic rows using typed accessors', async () => {
    const screen = await render(SortableGrid<Row>, {
      props: {
        rows,
        columns,
        accessors: {
          name: (row: Row) => row.name,
          games: (row: Row) => row.games,
        },
        initialSort: { key: 'games', direction: 'desc' },
      },
    });

    const bodyText = () =>
      [...screen.container.querySelectorAll('tbody tr')].map((row) =>
        row.textContent?.replace(/\s+/g, ' ').trim(),
      );

    expect(bodyText()[0]).toContain('Ahri');
    screen.container
      .querySelector<HTMLButtonElement>('button[aria-label="Sort by Games"]')
      ?.click();
    await vi.waitFor(() => expect(bodyText()[0]).toContain('Briar'));
  });
});
