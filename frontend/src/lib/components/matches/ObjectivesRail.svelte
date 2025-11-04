<script lang="ts">
  import type { TeamSummary, ObjectiveKind } from '$lib/types/matches';
  import { OBJECTIVES_ORDER } from '$lib/utils/matches';

  const props = $props<{
    blue: TeamSummary;
    red: TeamSummary;
  }>();

  const LABELS = {
    towers: 'TOW',
    inhibitors: 'INH',
    barons: 'BAR',
    dragons: 'DRG',
    heralds: 'HRD',
    elders_or_grubs: 'ELD'
  } as const satisfies Record<ObjectiveKind, string>;

  type Item = {
    key: ObjectiveKind;
    label: string;
    blue: number;
    red: number;
    diff: number; // red - blue
  };

  const items = $derived<Item[]>(
    (OBJECTIVES_ORDER as ObjectiveKind[]).map((key: ObjectiveKind) => {
      const b = Number(props.blue?.objectives?.[key] ?? 0);
      const r = Number(props.red?.objectives?.[key] ?? 0);
      return { key, label: LABELS[key], blue: b, red: r, diff: r - b };
    })
  );
</script>

<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
  {#each items as it}
    <div class="flex items-center justify-between rounded-md border border-slate-800/60 bg-slate-900/40 px-2 py-1">
      <span class="text-[10px] font-semibold tracking-wide text-slate-400">{it.label}</span>
      <div class="flex items-center gap-2 text-xs">
        <span class="text-sky-300">BLUE {it.blue}</span>
        <span class="text-slate-500">|</span>
        <span class="text-rose-300">RED {it.red}</span>
        {#if it.diff > 0}
          <span class="rounded bg-rose-500/10 px-1 py-0.5 text-rose-300">+{it.diff}</span>
        {:else if it.diff < 0}
          <span class="rounded bg-sky-500/10 px-1 py-0.5 text-sky-300">+{Math.abs(it.diff)}</span>
        {:else}
          <span class="rounded bg-slate-600/10 px-1 py-0.5 text-slate-400">EVEN</span>
        {/if}
      </div>
    </div>
  {/each}
</div>
