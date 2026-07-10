<script lang="ts">
  import type { TeamSummary } from '$lib/types/matches';
  import EditableMatchPlayerHeader from './EditableMatchPlayerHeader.svelte';
  import EditableMatchStatSection from './EditableMatchStatSection.svelte';
  import {
    statSections,
    type EditableMatchPlayer,
    type EditableStatValue,
  } from './editable-match-stats';

  const props = $props<{
    players: EditableMatchPlayer[];
    teams: { blue: TeamSummary; red: TeamSummary };
    onChange?: (
      playerId: string,
      field: string,
      value: EditableStatValue,
    ) => void;
    onSwapStats?: (playerId: string) => void;
    onSwapPlayer?: (playerId: string) => void;
    pendingPlayerSwap?: string | null;
    pendingStatsSwap?: string | null;
    scrollable?: boolean;
  }>();

  const players = $derived(props.players ?? []);
  const onChange = props.onChange;
  const onSwapStats = props.onSwapStats;
  const onSwapPlayer = props.onSwapPlayer;
  const pendingPlayerSwap = $derived(props.pendingPlayerSwap ?? null);
  const pendingStatsSwap = $derived(props.pendingStatsSwap ?? null);
  const scrollable = $derived(props.scrollable ?? true);

  const gridTemplate = $derived(
    `minmax(160px, 220px) repeat(${Math.max(players.length, 1)}, minmax(0, 1fr))`,
  );
</script>

<div class="surface-card space-y-4">
  <div
    class={`relative rounded-xl border border-[var(--border-default)] bg-[var(--surface-panel)] ${
      scrollable
        ? 'scrollbar-theme max-h-[75vh] min-h-[420px] overflow-y-auto'
        : 'overflow-visible'
    }`}
  >
    <div
      class="sticky top-0 z-20 grid items-center border-b border-[var(--border-default)] bg-[var(--surface-panel)] px-4 py-3 shadow-sm shadow-slate-950/40 backdrop-blur-sm"
      style={`grid-template-columns:${gridTemplate}`}
    >
      <div
        class="text-xs font-semibold tracking-wide text-[var(--color-accent)]"
      >
        Players
      </div>
      {#each players as player}
        <EditableMatchPlayerHeader
          {player}
          {pendingPlayerSwap}
          {pendingStatsSwap}
          {onSwapPlayer}
          {onSwapStats}
        />
      {/each}
    </div>

    {#each statSections as section}
      <EditableMatchStatSection {section} {players} {gridTemplate} {onChange} />
    {/each}
  </div>
</div>
