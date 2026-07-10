<script lang="ts">
  import type { MatchSummary } from '$lib/types/matches';
  import TeamLineUp from './TeamLineUp.svelte';
  import MatchStatsDetails from './MatchStatsDetails.svelte';

  const props = $props<{ match: MatchSummary }>();
  const m = $derived(props.match);
  const blueLabel = $derived(
    m.blue.displayName ?? m.blue.shortName ?? m.blue.name ?? 'Blue Side',
  );
  const redLabel = $derived(
    m.red.displayName ?? m.red.shortName ?? m.red.name ?? 'Red Side',
  );
  const winnerLabel = $derived(m.winner === 'Blue Side' ? blueLabel : redLabel);
  const vsLabel = $derived(`${blueLabel} vs ${redLabel}`);
  let open = $state(false);

  function headerTintStyle(winner: 'Blue Side' | 'Red Side', winPercent = 70) {
    const W = Math.max(0, Math.min(100, winPercent));
    const FEATHER = 8; // % width of the soft edge

    const blueSolid = 'rgba(19,165,255,0.24)';
    const redSolid = 'rgba(255,0,72,0.24)';
    const clear = 'rgba(0,0,0,0)';

    if (winner === 'Blue Side') {
      // solid blue to W%, then feather to clearm loser gets a shorter red feather from the right
      return `
      --cut:${W}%;
      background:
        linear-gradient(to right,
          ${blueSolid} 0%,
          ${blueSolid} var(--cut),
          ${clear} calc(var(--cut) + ${FEATHER}%)
        ),
        linear-gradient(to left,
          ${redSolid} 0%,
          ${redSolid} calc(100% - var(--cut)),
          ${clear} calc(100% - var(--cut) + ${FEATHER}%)
        );
    `;
    } else {
      return `
      --cut:${W}%;
      background:
        linear-gradient(to left,
          ${redSolid} 0%,
          ${redSolid} var(--cut),
          ${clear} calc(var(--cut) + ${FEATHER}%)
        ),
        linear-gradient(to right,
          ${blueSolid} 0%,
          ${blueSolid} calc(100% - var(--cut)),
          ${clear} calc(100% - var(--cut) + ${FEATHER}%)
        );
    `;
    }
  }
</script>

<article class="surface-card overflow-hidden">
  <!-- header -->
  <div class="relative px-5 py-4">
    <div
      class="pointer-events-none absolute inset-0 z-0"
      style={headerTintStyle(m.winner, 66)}
    ></div>
    <div
      class="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/12"
      aria-hidden="true"
    ></div>
    <div
      class="grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto_1fr] md:items-start"
    >
      <!-- left lineup -->
      <TeamLineUp team={m.blue} label="BLUE" accent="blue" />

      <!-- centered summary -->
      <div class="relative z-[1] text-center">
        <div
          class="mx-auto mb-2 flex w-fit items-center justify-center rounded-[4px] bg-black px-3 py-1 text-sm font-bold text-white"
        >
          {winnerLabel} • {m.blue.kills}-{m.red.kills} • {m.gameTime}
        </div>
        <div class="text-xs text-white/60">{vsLabel}</div>
        <div class="text-xs text-white/45">
          {m.map} • {m.queue} • {m.dateText}
        </div>
        {#if m.topDamage}
          <div class="mt-0.5 text-xs text-[var(--color-warning)]">
            TOP DMG: {m.topDamage.summoner} ({Math.round(
              m.topDamage.amount,
            ).toLocaleString()})
          </div>
        {/if}
      </div>

      <!-- right lineup -->
      <TeamLineUp team={m.red} label="RED" accent="red" />
    </div>
  </div>

  <div
    class="flex items-center justify-between gap-2 border-t border-[var(--border-default)] bg-black/25 px-5 py-2"
  >
    <div class="text-xs font-semibold text-[var(--color-accent)]">Overview</div>
    <button
      type="button"
      class="ui-button ui-button--ghost"
      onclick={() => (open = !open)}
      aria-expanded={open}
    >
      {open ? 'Hide details' : 'Show details'}
    </button>
  </div>

  {#if open}
    <div class="px-5 pt-3 pb-5">
      <MatchStatsDetails match={m} />
    </div>
  {/if}
</article>
