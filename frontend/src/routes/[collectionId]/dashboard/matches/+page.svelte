<script lang="ts">
  import type { MatchSummary } from '$lib/types/matches';
  import MatchesHeader from '$lib/components/matches/MatchesHeader.svelte';
  import ChampionStrip from '$lib/components/matches/ChampionStrip.svelte';

  const props = $props<{
    data: {
      matches: MatchSummary[];
      fetchedAt: number;
    };
  }>();

  const matches = $derived(props.data?.matches ?? []);
  const fetchedAt = $derived(props.data?.fetchedAt ?? Date.now());
</script>

<section class="space-y-6">
  <MatchesHeader lastUpdated={fetchedAt} total={matches.length} />

  {#if matches.length}
    <div class="space-y-4">
      {#each matches as m}
        <div class="rounded-xl border border-slate-900/60 bg-slate-900/30 px-5 py-4">
          <div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div class="flex items-center gap-3">
              <span class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-medium tracking-wide text-slate-300">
                BLUE
              </span>
              <ChampionStrip team={m.blue} size={36} />
            </div>

            <div class="text-center">
              <div class="text-slate-200 font-semibold">
                {m.winner} won • {m.red.kills}-{m.blue.kills} • {m.gameTime}
              </div>
              <div class="text-xs text-slate-400">{m.map} • {m.queue} • {m.dateText}</div>
              {#if m.topDamage}
                <div class="text-xs text-slate-400 mt-0.5">
                  Top DMG: {m.topDamage.summoner} ({Math.round(m.topDamage.amount).toLocaleString()})
                </div>
              {/if}
            </div>

            <div class="flex items-center justify-end gap-3">
              <ChampionStrip team={m.red} size={36} />
              <span class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-medium tracking-wide text-slate-300">
                RED
              </span>
            </div>
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
      no matches have been added yet
    </p>
  {/if}
</section>
