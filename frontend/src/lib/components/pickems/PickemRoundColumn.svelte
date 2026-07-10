<script lang="ts">
  import PickemMatchCard from './PickemMatchCard.svelte';

  export let title = 'Round';
  export let cards: Array<{
    match: {
      matchId: string;
      label?: string;
      bo: number;
      result?: { winner?: 'a' | 'b' };
    };
    participants: Array<{
      side: 'a' | 'b';
      id: string | null;
      name: string;
      ready: boolean;
    }>;
    selectedTeamId: string | null;
  }> = [];
  export let alignIndex: number | null = null;
  export let lane: 'upper' | 'lower' | 'finals' | undefined = undefined;
  export let locked = false;
  export let laneTopPad = 0;

  export let baseGap = 12;
  export let compact = false;

  let cardH = 74;
  let listEl: HTMLDivElement;

  import { createEventDispatcher, onMount, tick } from 'svelte';
  const dispatch = createEventDispatcher<{
    pick: { matchId: string; teamId: string | null };
  }>();

  $: effGap = compact ? 8 : baseGap;
  $: columnIndex = alignIndex ?? 0;

  async function measureCardHeight() {
    await tick();
    const probe = listEl?.querySelector<HTMLElement>('.js-pickem-card');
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
    if (!lane || lane === 'upper') {
      if (columnIndex === 0) return i === 0 ? laneTopPad : effGap;
    }
    const r = effRound();
    if (i === 0) return firstTopForRound(r);
    return stepGapForRound(r);
  }

  function forwardPick(
    event: CustomEvent<{ matchId: string; teamId: string | null }>,
  ) {
    dispatch('pick', event.detail);
  }
</script>

<div
  class={compact
    ? 'w-[220px] shrink-0 snap-start'
    : 'w-[260px] shrink-0 snap-start'}
>
  <div
    class="mb-2 flex h-7 items-center justify-between px-2 text-xs text-zinc-400"
  >
    <span>{title}</span>
  </div>

  <div bind:this={listEl}>
    {#each cards as card, i}
      <div style={`margin-top:${topMarginForIndex(i)}px`}>
        <div class="js-pickem-card">
          <PickemMatchCard
            match={{
              matchId: card.match.matchId,
              label: card.match.label,
              bo: card.match.bo,
              result: card.match.result,
            }}
            participants={card.participants}
            selectedTeamId={card.selectedTeamId}
            {locked}
            on:pick={forwardPick}
          />
        </div>
      </div>
    {/each}
  </div>
</div>
