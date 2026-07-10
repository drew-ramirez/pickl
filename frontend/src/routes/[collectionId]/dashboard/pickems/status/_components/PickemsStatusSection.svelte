<script lang="ts">
  import StatusCard from '$lib/components/pickems/StatusCard.svelte';

  type LeaderEntry = {
    label: string;
    value: number | string;
    percent?: number;
    icon?: string | null;
    subtitle?: string;
  };

  type PickemsStatusCardConfig = {
    title: string;
    entries: LeaderEntry[];
    wide?: boolean;
  };

  const props = $props<{
    cards: PickemsStatusCardConfig[];
  }>();

  const cards = $derived(props.cards ?? []);
</script>

<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
  {#each cards as card}
    {#if card.wide}
      <div class="lg:col-span-2">
        <StatusCard title={card.title} entries={card.entries} />
      </div>
    {:else}
      <StatusCard title={card.title} entries={card.entries} />
    {/if}
  {/each}
</div>
