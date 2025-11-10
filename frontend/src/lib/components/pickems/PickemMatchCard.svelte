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

    if (disabled) {
      return base + ' border border-dashed border-white/5 text-white/40 cursor-not-allowed';
    }

    if (isSelected(p.id)) {
      if (winnerSide && isThisSideWinner) {
        return (
          base +
          ' border border-emerald-400/70 bg-emerald-400/15 text-emerald-50 shadow-[0_0_18px_rgba(16,185,129,0.22)]'
        );
      }
      if (winnerSide && !isThisSideWinner) {
        return (
          base +
          ' border border-rose-400/60 bg-rose-400/10 text-rose-50 shadow-[0_0_18px_rgba(244,63,94,0.18)]'
        );
      }
      return base + ' border border-emerald-400/50 bg-emerald-400/10 text-emerald-50';
    }

    if (winnerSide && isThisSideWinner) {
      return base + ' border border-emerald-400/30 bg-emerald-400/5 text-slate-50';
    }

    return (
      base +
      ' border border-white/0 bg-white/0 text-slate-100 hover:border-emerald-400/40 hover:bg-emerald-500/5'
    );
  }

  function rightBadge(p: Participant) {
    const winnerSide = match.result?.winner;
    if (!p.ready) return null;
    if (winnerSide) {
      if (winnerSide === p.side) return 'winner';
      return 'loser';
    }
    if (isSelected(p.id)) return 'pick';
    return null;
  }
</script>

<div
  class="min-h-[66px] rounded-2xl border border-white/5 bg-slate-950/30 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.25)]"
>
  <div class="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wide text-white/35">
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
        <span class="truncate">{p.name}</span>

        {#if rightBadge(p) === 'winner'}
          <span
            class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[11px] font-bold text-slate-950"
            aria-label="correct"
          >
            ✓
          </span>
        {:else if rightBadge(p) === 'loser'}
          <span
            class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-400 text-[11px] font-bold text-slate-950"
            aria-label="incorrect"
          >
            ✕
          </span>
        {:else if rightBadge(p) === 'pick'}
          <span
            class="inline-flex items-center rounded-full bg-white/10 px-2 text-[10px] uppercase tracking-wide text-slate-50/90"
          >
            pick
          </span>
        {/if}
      </button>
    {/each}
  </div>
</div>
