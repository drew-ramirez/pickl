<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  // local type only (no export)
  type Participant = {
    side: 'a' | 'b';
    id: string | null;
    name: string;
    ready: boolean;
  };

  // props
  export let match: {
    matchId: string;
    label?: string;
    bo: number;
    // only winner, no scores
    result?: { winner?: 'a' | 'b' };
  };

  export let participants: Participant[] = [];
  export let selectedTeamId: string | null = null;
  export let locked = false;

  const dispatch = createEventDispatcher<{
    pick: { matchId: string; teamId: string | null };
  }>();

  function isSelected(id: string | null) {
    return selectedTeamId === id;
  }

  function handlePick(p: Participant) {
    if (locked || !p.ready) return;
    dispatch('pick', { matchId: match.matchId, teamId: p.id });
  }

  function rowClass(p: Participant) {
    const base =
      'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition';
    const disabled = !p.ready || locked;
    const winnerSide = match.result?.winner;
    const isThisSideWinner = winnerSide === p.side;
    const isPicked = isSelected(p.id);

    if (disabled) {
      return `${base} cursor-default border border-white/10 bg-transparent text-white/45`;
    }

    if (isPicked) {
      const pickedBase = `${base} border border-amber-300/40 bg-amber-500/12 text-amber-50`;
      if (winnerSide && isThisSideWinner) {
        return `${pickedBase} border-emerald-300/55 bg-emerald-500/15`;
      }
      if (winnerSide && !isThisSideWinner) {
        return `${pickedBase} border-rose-300/45 bg-rose-500/15`;
      }
      return pickedBase;
    }

    if (winnerSide && isThisSideWinner) {
      return `${base} border border-emerald-400/30 bg-emerald-400/5 text-slate-50`;
    }

    return `${base} border border-transparent bg-transparent text-slate-100`;
  }

  function rightBadge(p: Participant) {
    const winnerSide = match.result?.winner;
    if (!p.ready) return null;
    if (winnerSide) {
      if (winnerSide === p.side) return 'winner';
      return 'loser';
    }
    return null;
  }
</script>

<div class="ui-panel-muted min-h-[66px] p-3">
  <div class="mb-2 flex items-center justify-between text-xs text-zinc-400">
    <span>{match.label ?? 'Match'}</span>
    <span>BO{match.bo}</span>
  </div>

  <div class="space-y-1">
    {#each participants as p}
      <button
        type="button"
        class={rowClass(p)}
        on:click={() => handlePick(p)}
        disabled={locked || !p.ready}
      >
        <div class="flex min-w-0 items-center gap-2">
          {#if isSelected(p.id)}
            <span
              class="h-2.5 w-2.5 rounded-full bg-amber-300"
              aria-label="your pick"
            ></span>
          {/if}
          <span class="truncate">{p.name}</span>
        </div>

        {#if rightBadge(p) === 'winner'}
          <span
            class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--status-success-text)] text-[11px] font-bold text-black"
            aria-label="correct"
          >
            ✓
          </span>
        {:else if rightBadge(p) === 'loser'}
          <span
            class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--status-danger-text)] text-[11px] font-bold text-black"
            aria-label="incorrect"
          >
            ✗
          </span>
        {/if}
      </button>
    {/each}
  </div>
</div>
