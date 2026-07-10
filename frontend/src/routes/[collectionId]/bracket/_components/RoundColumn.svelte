<script lang="ts">
  import type { Match } from '$lib/types/bracket';
  import MatchCard from './MatchCard.svelte';
  import { createEventDispatcher, onMount, tick } from 'svelte';

  export let title = 'Round';
  export let matches: Match[] = [];
  export let roundIndex = 0;
  export let alignIndex: number | null = null;
  export let lane: 'upper' | 'lower' | 'finals' | 'swiss' | undefined =
    undefined;
  export let editable = true;

  // compact mode (Swiss uses this)
  export let compact = false;

  // base spacing for round 1 (kept configurable)
  export let baseGap = 12;
  // optional nudge to push entire lane downward (used on lower)
  export let laneTopPad = 0;

  let cardH = 84; // fallback
  let listEl: HTMLDivElement;
  const dispatch = createEventDispatcher();

  // effective gap
  $: effGap = compact ? 8 : baseGap;
  $: columnIndex = alignIndex ?? roundIndex;

  async function measureCardHeight() {
    await tick();
    const probe = listEl?.querySelector<HTMLElement>('.js-card');
    if (!probe) return;
    const apply = () => {
      cardH = Math.max(1, probe.offsetHeight);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(probe);
  }

  onMount(measureCardHeight);

  const block = () => cardH + effGap;

  function effRound(): number {
    if (lane === 'lower') return Math.max(1, Math.ceil((columnIndex + 1) / 2));
    return columnIndex;
  }

  function firstTopForRound(r: number): number {
    const windowHeight = block() * (1 << r);
    return Math.max(0, windowHeight / 2 - cardH / 2) + laneTopPad;
  }

  function stepGapForRound(r: number): number {
    const windowHeight = block() * (1 << r);
    return Math.max(0, windowHeight - cardH);
  }

  function topMarginForIndex(i: number): number {
    // Round-1 compaction for single/upper lanes
    if (!lane || lane === 'upper') {
      if (columnIndex === 0) return i === 0 ? laneTopPad : effGap;
    }
    const r = effRound();
    if (i === 0) return firstTopForRound(r);
    return stepGapForRound(r);
  }

  function handleCollapse() {
    dispatch('collapse');
  }
</script>

<!-- narrower column when compact -->
<div
  class={compact
    ? 'w-[220px] shrink-0 snap-start'
    : 'w-[280px] shrink-0 snap-start'}
>
  <div
    class="mb-2 flex h-7 items-center justify-between rounded-[5px] bg-[var(--surface-card)] px-2 text-[11px] font-semibold text-[var(--color-accent)]"
  >
    <span>{title}</span>
    <div class="flex items-center gap-1">
      <button
        type="button"
        onclick={handleCollapse}
        class="rounded px-1.5 py-0.5 text-[10px] text-white/45 transition hover:bg-[var(--surface-accent-muted)] hover:text-white"
        title="Collapse column"
      >
        Hide
      </button>
    </div>
  </div>

  <div bind:this={listEl}>
    {#each matches as m, i}
      <div style="margin-top: {topMarginForIndex(i)}px;">
        <div class="js-card">
          <MatchCard match={m} {compact} {editable} />
        </div>
      </div>
    {/each}
  </div>
</div>
