<script lang="ts">
  import BalancedBar from './BalancedBar.svelte';
  import type { TeamSummary, ObjectiveKind } from '$lib/types/matches';

  interface Props {
    blue: TeamSummary;
    red: TeamSummary;
  }

  let { blue, red }: Props = $props();

  // objective labels in display order
  const ORDER: ObjectiveKind[] = [
    'towers',
    'inhibitors',
    'barons',
    'dragons',
    'heralds',
    'grubs',
  ];

  const LABELS: Record<ObjectiveKind, string> = {
    towers: 'TOWERS',
    inhibitors: 'INHIBITORS',
    barons: 'BARONS',
    dragons: 'DRAGONS',
    heralds: 'RIFT HERALDS',
    grubs: 'VOIDGRUBS',
  };

  const items = $derived(
    ORDER.map((key) => ({
      key,
      label: LABELS[key],
      left: Number(blue.objectives[key] ?? 0),
      right: Number(red.objectives[key] ?? 0),
    })),
  );
</script>

<div class="space-y-3">
  <p class="text-xs font-semibold text-[var(--color-accent)]">
    Objectives and team totals
  </p>

  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {#each items as it}
      <div class="surface-card p-3">
        <div class="mb-2 text-center text-[11px] font-semibold text-white/70">
          {it.label}
        </div>

        <BalancedBar left={it.left} right={it.right} height={12} />

        <div
          class="mt-2 flex items-center justify-between text-[11px] font-medium"
        >
          <span class="text-[var(--color-info)]">BLUE {it.left}</span>
          <span class="text-[var(--color-danger)]">RED {it.right}</span>
        </div>
      </div>
    {/each}
  </div>
</div>
