<script lang="ts">
  import BalancedBar from './BalancedBar.svelte';
  import type { TeamSummary } from '$lib/types/matches';

  let { blue, red }: { blue: TeamSummary; red: TeamSummary } = $props();

  function fmt(n: number) {
    return Math.round(n).toLocaleString();
  }

  const rows = $derived([
    {
      key: 'DAMAGE',
      left: blue.totalDamageToChamps,
      right: red.totalDamageToChamps,
    },
    { key: 'VISION', left: blue.totalVisionScore, right: red.totalVisionScore },
    {
      key: 'OBJECTIVE DMG',
      left: blue.totalObjectiveDamage,
      right: red.totalObjectiveDamage,
    },
    { key: 'CS', left: blue.totalCs, right: red.totalCs },
    { key: 'GOLD', left: blue.gold, right: red.gold },
  ]);
</script>

<div class="surface-card p-3">
  <div class="mb-3 flex items-center justify-between text-xs font-semibold">
    <span class="text-[var(--color-info)]">Blue totals</span>
    <span class="text-[var(--color-danger)]">Red totals</span>
  </div>

  <div class="space-y-3">
    {#each rows as r}
      <div>
        <div class="mb-1 text-center text-[11px] font-semibold text-white/70">
          {r.key}
        </div>

        <div class="flex items-center gap-3">
          <div class="w-24 text-right text-[12px] font-semibold text-white">
            {fmt(r.left)}
          </div>

          <div class="grow">
            <BalancedBar left={r.left} right={r.right} />
          </div>

          <div class="w-24 text-[12px] font-semibold text-white">
            {fmt(r.right)}
          </div>
        </div>
      </div>
    {/each}
  </div>
</div>
