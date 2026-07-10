<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import SpotlightCard from './SpotlightCard.svelte';

  const { Story } = defineMeta({
    title: 'System/SpotlightCard',
    component: SpotlightCard,
    tags: ['autodocs'],
  });
</script>

<Story name="Tones">
  <div class="grid w-[min(60rem,calc(100vw-2rem))] gap-3 sm:grid-cols-2">
    {#each [{ tone: 'info', label: 'Most Picked', value: '18' }, { tone: 'success', label: 'Best WR', value: '68.4%' }, { tone: 'warning', label: 'Highest CS/M', value: '9.1' }, { tone: 'danger', label: 'Most Banned', value: '14' }] as card}
      <SpotlightCard
        label={card.label}
        value={card.value}
        title="League player"
        detail="12 games"
        tone={card.tone as 'info' | 'success' | 'warning' | 'danger'}
      >
        {#snippet media()}
          <div
            class="grid h-full w-full place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] text-lg font-bold text-[var(--color-accent-soft)]"
          >
            LP
          </div>
        {/snippet}
      </SpotlightCard>
    {/each}
  </div>
</Story>
