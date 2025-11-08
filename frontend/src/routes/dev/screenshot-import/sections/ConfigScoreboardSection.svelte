<!-- src/routes/dev/screenshot-import/sections/ConfigScoreboardSection.svelte -->
<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type {
    PlayerRow,
    ScreenshotConfig,
    TeamSide
  } from '$lib/esports/screenshot-import/types';
  import { createEventDispatcher } from 'svelte';

  const p = $props<{
    players: PlayerRow[];
    config: ScreenshotConfig;
    teamNames: Record<TeamSide, string>;
    teamOrder: TeamSide[];
    champions: Array<{ displayName: string }>;
    pendingChampionSwap: string | null;
    pendingStatsSwap: string | null;
  }>();

  const players = $derived(p.players);
  const config = $derived(p.config);
  const teamNames = $derived(p.teamNames);
  const teamOrder = $derived(p.teamOrder);
  const champions = $derived(p.champions);
  const pendingChampionSwap = $derived(p.pendingChampionSwap);
  const pendingStatsSwap = $derived(p.pendingStatsSwap);

  const dispatch = createEventDispatcher();

  let activeSearch = $state<string | null>(null);

  const teamRoster = (side: TeamSide) => players.filter((row) => row.team === side);

  const normalize = (value: string) => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getChampionSuggestions = (query: string) => {
    const q = normalize(query);
    if (!q) return champions.slice(0, 10);
    const starts = champions.filter((c) => normalize(c.displayName).startsWith(q));
    const includes = champions.filter(
      (c) => !starts.includes(c) && normalize(c.displayName).includes(q)
    );
    return [...starts, ...includes].slice(0, 10);
  };

  const handleTeam1Side = (value: 'Blue Side' | 'Red Side') => {
    dispatch('setTeam1Side', { side: value });
  };

  const handleBanInput = (side: TeamSide, index: number, value: string) => {
    dispatch('updateBan', { side, index, value });
  };

  const handlePlayerInput = (id: string, field: keyof PlayerRow, value: string) => {
    dispatch('updatePlayer', { id, field, value });
  };

  const handleToggleSwap = (id: string) => {
    dispatch('toggleSwap', { id });
  };

  const handleToggleStatsSwap = (id: string) => {
    dispatch('toggleStatsSwap', { id });
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(
      'click',
      (event) => {
        const target = event.target as HTMLElement;
        if (!target.closest('[data-champsearch]')) {
          activeSearch = null;
        }
      },
      true
    );
  }
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
  <header class="mb-6 space-y-2">
    <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 2</p>
    <h2 class="text-xl font-semibold text-slate-50">Author the config.json</h2>
    <p class="text-xs text-slate-400">
      Set Team 1 side, enter bans, and fill each roster slot using champ search — in a layout that mirrors the LoL scoreboard.
    </p>
  </header>

  <!-- top controls -->
  <div class="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
    <div>
      <p class="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500">Team 1 side</p>
      <select
        class="mt-2 w-[180px] rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
        value={config.team1_side}
        onchange={(event) => handleTeam1Side((event.currentTarget.value as 'Blue Side' | 'Red Side') ?? 'Blue Side')}
      >
        <option value="Blue Side">Blue Side</option>
        <option value="Red Side">Red Side</option>
      </select>
    </div>
    <p class="text-[11px] text-slate-500">This must match which team was on the left in the real scoreboard.</p>
  </div>

  <!-- two columns -->
  <div class="grid gap-6 lg:grid-cols-2">
    {#each teamOrder as side}
      <div class="rounded-2xl border border-slate-800/70 bg-slate-950/50 overflow-hidden">
        <!-- side header -->
        <div
          class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
            side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
          }`}
        >
          <span>{teamNames[side]}</span>
          <span class="text-[10px] uppercase tracking-[0.3em] text-slate-200/80">{teamRoster(side).length} players</span>
        </div>

        <!-- bans -->
        <div class="border-b border-slate-800/50 bg-slate-950/40 px-5 py-4">
          <p class="mb-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500">Bans</p>
          <div class="flex flex-wrap gap-2">
            {#each (side === 'blue' ? config.blue_bans : config.red_bans) as ban, index}
              <div class="relative" data-champsearch>
                <input
                  type="text"
                  value={ban}
                  placeholder={`Ban ${index + 1}`}
                  class="w-[118px] rounded-md border border-slate-800/60 bg-slate-950/50 px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  oninput={(event) => handleBanInput(side, index, event.currentTarget.value)}
                  onfocus={() => (activeSearch = `${side}-ban-${index}`)}
                />
                {#if activeSearch === `${side}-ban-${index}` && getChampionSuggestions(ban).length}
                  <ul class="absolute z-[2002] mt-1 max-h-56 w-[220px] overflow-auto rounded-md border border-slate-800 bg-slate-950/95 p-1 text-[11px] shadow-xl">
                    {#each getChampionSuggestions(ban) as champ}
                      <li>
                        <button
                          type="button"
                          class="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-slate-800/80"
                          onclick={() => {
                            handleBanInput(side, index, champ.displayName);
                            activeSearch = null;
                          }}
                        >
                          <ChampionIcon
                            champion={champ.displayName}
                            class="h-5 w-5 shrink-0"
                            imageClass="rounded"
                            placeholderClass="text-[9px]"
                          />
                          <span>{champ.displayName}</span>
                        </button>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/each}
          </div>
        </div>

        <!-- players -->
        <div class="overflow-x-auto">
          <div
            class="min-w-[820px] grid gap-3 bg-slate-950/10 px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500"
            style="grid-template-columns: 34px 1.35fr 1fr;"
          >
            <span class="text-center">#</span>
            <span>Champion / Summoner</span>
            <span>Stats</span>
          </div>

          {#each teamRoster(side) as player}
            <div
              class="min-w-[820px] grid items-center gap-3 px-5 py-3"
              style="grid-template-columns: 34px 1.35fr 1fr;"
            >
              <div class="text-center text-[11px] font-semibold text-slate-500">
                {player.slot.toString().padStart(2, '0')}
              </div>

              <!-- champ + summoner -->
              <div class="relative flex items-center gap-3" data-champsearch>
                <button
                  type="button"
                  onclick={() => handleToggleSwap(player.id)}
                  class={`flex flex-1 items-center gap-3 rounded-md border px-2 py-2 text-left transition ${
                    pendingChampionSwap === player.id
                      ? 'border-pink-400/80 bg-pink-500/10'
                      : pendingChampionSwap
                        ? 'border-pink-500/10 hover:border-pink-400/40'
                        : 'border-slate-800/20 hover:border-slate-700/60'
                  }`}
                >
                  <ChampionIcon
                    champion={player.champion}
                    class="h-10 w-10 shrink-0"
                    imageClass="rounded-md"
                    placeholderClass="text-[10px]"
                  />
                  <div class="flex flex-col gap-1">
                    <input
                      type="text"
                      value={player.champion}
                      placeholder="Champion"
                      class="h-7 w-[200px] rounded-md border border-slate-900/40 bg-slate-950/50 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                      onclick={(event) => {
                        event.stopPropagation();
                        activeSearch = player.id;
                      }}
                      oninput={(event) => {
                        handlePlayerInput(player.id, 'champion', event.currentTarget.value);
                        activeSearch = player.id;
                      }}
                    />
                    <input
                      type="text"
                      value={player.summoner}
                      placeholder="Summoner"
                      class="h-7 w-[200px] rounded-md border border-slate-900/40 bg-slate-950/50 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                      onclick={(event) => event.stopPropagation()}
                      oninput={(event) => handlePlayerInput(player.id, 'summoner', event.currentTarget.value)}
                    />
                  </div>
                </button>

                {#if activeSearch === player.id && getChampionSuggestions(player.champion).length}
                  <ul
                    class="absolute left-14 top-[68px] z-[2002] max-h-60 w-[260px] overflow-auto rounded-md border border-slate-800 bg-slate-950/95 p-1 text-[11px] shadow-xl"
                  >
                    {#each getChampionSuggestions(player.champion) as champ}
                      <li>
                        <button
                          type="button"
                          class="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-slate-800/80"
                          onclick={() => {
                            handlePlayerInput(player.id, 'champion', champ.displayName);
                            activeSearch = null;
                          }}
                        >
                          <ChampionIcon
                            champion={champ.displayName}
                            class="h-6 w-6 shrink-0"
                            imageClass="rounded"
                            placeholderClass="text-[9px]"
                          />
                          <span>{champ.displayName}</span>
                        </button>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>

              <!-- stats -->
              <button
                type="button"
                onclick={() => handleToggleStatsSwap(player.id)}
                class={`flex items-center gap-2 rounded-md border px-2 py-2 transition ${
                  pendingStatsSwap === player.id
                    ? 'border-pink-400/80 bg-pink-500/5'
                    : pendingChampionSwap
                      ? 'cursor-not-allowed opacity-60 border-transparent'
                      : 'border-slate-800/20 hover:border-slate-700/50'
                }`}
                disabled={!!pendingChampionSwap}
              >
                <input
                  type="text"
                  value={player.kda}
                  placeholder="K/D/A"
                  class="h-7 w-[70px] rounded-md border border-slate-900/50 bg-slate-950/50 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  onclick={(event) => event.stopPropagation()}
                  oninput={(event) => handlePlayerInput(player.id, 'kda', event.currentTarget.value)}
                />
                <input
                  type="text"
                  value={player.cs}
                  placeholder="CS"
                  class="h-7 w-[60px] rounded-md border border-slate-900/50 bg-slate-950/50 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  onclick={(event) => event.stopPropagation()}
                  oninput={(event) => handlePlayerInput(player.id, 'cs', event.currentTarget.value)}
                />
                <input
                  type="text"
                  value={player.gold}
                  placeholder="Gold"
                  class="h-7 w-[70px] rounded-md border border-slate-900/50 bg-slate-950/50 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  onclick={(event) => event.stopPropagation()}
                  oninput={(event) => handlePlayerInput(player.id, 'gold', event.currentTarget.value)}
                />
                <input
                  type="text"
                  value={player.damage}
                  placeholder="DMG"
                  class="h-7 w-[75px] rounded-md border border-slate-900/50 bg-slate-950/50 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  onclick={(event) => event.stopPropagation()}
                  oninput={(event) => handlePlayerInput(player.id, 'damage', event.currentTarget.value)}
                />
              </button>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
</section>
