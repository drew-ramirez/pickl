<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import SortableGrid from './SortableGrid.svelte';

  const { Story } = defineMeta({
    title: 'System/SortableGrid',
    component: SortableGrid,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  type SampleRow = { player: string; games: number; winRate: number };
  const rows: SampleRow[] = [
    { player: 'Ahri Main', games: 12, winRate: 58.3 },
    { player: 'Briar Main', games: 9, winRate: 66.7 },
    { player: 'Cait Main', games: 15, winRate: 53.3 },
  ];
  const columns = [
    { key: 'player' as const, label: 'Player', width: '180px' },
    { key: 'games' as const, label: 'Games', align: 'right' as const },
    { key: 'winRate' as const, label: 'Win rate', align: 'right' as const },
  ];
  const accessors = {
    player: (row: SampleRow) => row.player,
    games: (row: SampleRow) => row.games,
    winRate: (row: SampleRow) => row.winRate,
  };
</script>

<Story name="Default">
  <div class="w-[min(40rem,calc(100vw-2rem))]">
    <SortableGrid
      {rows}
      {columns}
      {accessors}
      initialSort={{ key: 'games', direction: 'desc' }}
      stickyFirstColumn={false}
    />
  </div>
</Story>
