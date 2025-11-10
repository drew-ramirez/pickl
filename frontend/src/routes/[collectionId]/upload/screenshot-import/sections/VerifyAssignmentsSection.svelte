<!-- src/routes/dev/screenshot-import/sections/VerifyAssignmentsSection.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { PlayerRow, TeamSide } from '../types';

  export let players: PlayerRow[] = [];
  export let teamNames: Record<TeamSide, string>;
  export let teamOrder: TeamSide[] = ['blue', 'red'];
  export let pendingChampionSwap: string | null = null;
  export let pendingStatsSwap: string | null = null;
  export let exportPreview = '';
  export let copyFeedback = '';

  const dispatch = createEventDispatcher();

  const teamRoster = (side: TeamSide) => players.filter((p) => p.team === side);

  const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
    dispatch('updatePlayer', { id, field, value });
  };

  const toggleSwap = (id: string) => {
    dispatch('toggleSwap', { id });
  };

  const toggleStatsSwap = (id: string) => {
    dispatch('toggleStatsSwap', { id });
  };

  const copyPayload = () => dispatch('copy');
  const clearOverrides = () => dispatch('clear');
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
  <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 4</p>
      <h2 class="text-xl font-semibold text-slate-50">Verify parser assignments</h2>
      <p class="text-xs text-slate-400">
        Use swaps or inline edits to fix any mismatched champion/summoner pairs or stat columns.
      </p>
    </div>
    <div class="flex flex-col items-end gap-2">
      {#if pendingChampionSwap || pendingStatsSwap}
        <span class="rounded-full border border-amber-500/50 bg-amber-500/5 px-3 py-1 text-xs text-amber-100">
          {#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
          {#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
        </span>
      {/if}
      <button
        type="button"
        class="rounded-md border border-slate-700/70 bg-slate-900/70 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
        onclick={clearOverrides}
        disabled={!exportPreview}
      >
        Clear all edits
      </button>
    </div>
  </header>

  <div class="flex flex-col gap-8">
    {#each teamOrder as side}
      <div class="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950/60">
        <div
          class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
            side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
          }`}
        >
          <span>{teamNames[side]}</span>
          <span class="text-xs uppercase tracking-[0.3em] text-slate-200/80">{teamRoster(side).length} players</span>
        </div>

        <div class="overflow-x-auto">
          <div
            class="min-w-[880px] grid gap-3 bg-slate-950/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.35em] text-slate-400"
            style="grid-template-columns: 50px 250px 90px 70px 90px 110px;"
          >
            <span class="text-center">#</span>
            <span>Champion / Summoner</span>
            <span class="text-center">KDA</span>
            <span class="text-center">CS</span>
            <span class="text-center">Gold</span>
            <span class="text-center">Damage</span>
          </div>

          {#each teamRoster(side) as player}
            <div
              class={`min-w-[880px] grid items-center gap-3 px-4 py-2 ${
                pendingChampionSwap === player.id || pendingStatsSwap === player.id ? 'bg-pink-500/5' : ''
              }`}
              style="grid-template-columns: 50px 250px 90px 70px 90px 110px;"
            >
              <div class="flex items-center justify-center text-xs font-semibold tracking-[0.4em] text-slate-500">
                {player.slot.toString().padStart(2, '0')}
              </div>

              <button
                type="button"
                onclick={() => toggleSwap(player.id)}
                aria-label={`Swap champion/summoner for ${player.summoner || player.champion || 'this row'}`}
                class={`flex items-center gap-3 rounded-md border transition px-3 py-2 min-h-[72px] text-left ${
                  pendingChampionSwap === player.id
                    ? 'border-pink-400/80 bg-pink-500/10'
                    : pendingChampionSwap
                      ? 'border-pink-500/10 hover:border-pink-400/40'
                      : 'border-transparent hover:border-slate-700/80'
                }`}
              >
                <ChampionIcon
                  champion={player.champion}
                  class="h-11 w-11 shrink-0"
                  imageClass="rounded-md"
                  placeholderClass="text-[10px]"
                />
                <div class="flex flex-col gap-1">
                  <input
                    type="text"
                    value={player.champion}
                    placeholder="Champion"
                    class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'champion', (event.currentTarget as HTMLInputElement).value)}
                  />
                  <input
                    type="text"
                    value={player.summoner}
                    placeholder="Summoner"
                    class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'summoner', (event.currentTarget as HTMLInputElement).value)}
                  />
                </div>
              </button>

              <button
                type="button"
                onclick={() => toggleStatsSwap(player.id)}
                aria-label={`Swap stats for ${player.summoner || player.champion || 'this row'}`}
                style="grid-column: 3 / 7;"
                class={`rounded-md border transition px-3 py-3 min-h-[72px] flex items-center ${
                  pendingChampionSwap
                    ? 'cursor-not-allowed opacity-60 border-transparent'
                    : pendingStatsSwap === player.id
                      ? 'border-pink-400/80 bg-pink-500/5'
                      : 'border-transparent hover:border-slate-700/70'
                }`}
              >
                <div class="grid w-full grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={player.kda}
                    placeholder="K / D / A"
                    class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'kda', (event.currentTarget as HTMLInputElement).value)}
                  />
                  <input
                    type="text"
                    value={player.cs}
                    placeholder="CS"
                    class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'cs', (event.currentTarget as HTMLInputElement).value)}
                  />
                  <input
                    type="text"
                    value={player.gold}
                    placeholder="Gold"
                    class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'gold', (event.currentTarget as HTMLInputElement).value)}
                  />
                  <input
                    type="text"
                    value={player.damage}
                    placeholder="Damage"
                    class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                    onclick={(event) => event.stopPropagation()}
                    oninput={(event) => updatePlayer(player.id, 'damage', (event.currentTarget as HTMLInputElement).value)}
                  />
                </div>
              </button>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
</section>

<section class="mt-6 rounded-3xl border border-slate-800/70 bg-slate-950/70 p-6">
  <header class="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div>
      <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Live payload</p>
      <h3 class="text-lg font-semibold text-slate-50">Export preview (auto-updates)</h3>
    </div>
    <div class="flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
        onclick={copyPayload}
        disabled={!exportPreview}
      >
        Copy payload
      </button>
      {#if copyFeedback}
        <span class="text-xs font-semibold text-emerald-300">{copyFeedback}</span>
      {/if}
    </div>
  </header>

  {#if exportPreview}
    <textarea
      class="h-72 w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-xs font-mono text-pink-100"
      readonly
      value={exportPreview}
    ></textarea>
  {:else}
    <p class="text-sm text-slate-500">Run the parser to populate the live payload viewer.</p>
  {/if}
</section>
