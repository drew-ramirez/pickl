<!-- src/routes/[collectionId]/upload/screenshot-import/sections/ConfigScoreboardSection.svelte -->
<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type {
    PlayerRow,
    ScreenshotConfig,
    TeamSide,
    TeamObjectives,
    ObjectiveKey
  } from '../types';
  import { createEventDispatcher } from 'svelte';

  // collection-level players you plumbed in
  type CollectionPlayer = {
    name: string;
    team?: string;
  };

  const p = $props<{
    players: PlayerRow[];
    config: ScreenshotConfig;
    teamNames: Record<TeamSide, string>;
    teamOrder: TeamSide[];
    champions: Array<{ displayName: string }>;
    pendingChampionSwap: string | null;
    pendingStatsSwap: string | null;
    objectives: Record<TeamSide, TeamObjectives>;
    collectionPlayers?: CollectionPlayer[];
  }>();

  const players = $derived(p.players);
  const config = $derived(p.config);
  const teamNames = $derived(p.teamNames);
  const teamOrder = $derived(p.teamOrder);
  const champions = $derived(p.champions);
  const pendingChampionSwap = $derived(p.pendingChampionSwap);
  const pendingStatsSwap = $derived(p.pendingStatsSwap);
  const objectives = $derived(p.objectives);
  const collectionPlayers = $derived(p.collectionPlayers ?? []);

  const dispatch = createEventDispatcher();

  // values:
  // - player.id -> champion dropdown
  // - `${side}-ban-${rowIndex}` -> ban dropdown
  // - `summoner-${player.id}` -> summoner dropdown
  let activeSearch = $state<string | null>(null);

  const objectiveSlots: Array<{ key: ObjectiveKey; label: string }> = [
    { key: 'towers', label: 'Towers' },
    { key: 'inhibitors', label: 'Inhibitors' },
    { key: 'barons', label: 'Barons' },
    { key: 'dragons', label: 'Dragons' },
    { key: 'heralds', label: 'Heralds' },
    { key: 'elders_or_grubs', label: 'Voidgrubs' }
  ];

  const teamRoster = (side: TeamSide) =>
    players.filter((row: PlayerRow) => row.team === side);

  const bansFor = (side: TeamSide) => (side === 'blue' ? config.blue_bans : config.red_bans);
  const MIN_ROWS = 5;

  const rowsFor = (side: TeamSide) => {
    const roster = teamRoster(side);
    const bans = bansFor(side);
    const len = Math.max(roster.length, bans.length, MIN_ROWS);
    return Array.from({ length: len }, (_, index) => index);
  };

  const normalize = (value: string) => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // champion suggestions
  const getChampionSuggestions = (query: string) => {
    const q = normalize(query);
    if (!q) return champions.slice(0, 10);
    const starts = champions.filter(
      (c: { displayName: string }) => normalize(c.displayName).startsWith(q)
    );
    const includes = champions.filter(
      (c: { displayName: string }) =>
        !starts.includes(c) && normalize(c.displayName).includes(q)
    );
    return [...starts, ...includes].slice(0, 10);
  };

  // summoner suggestions from collectionPlayers
  const getSummonerSuggestions = (query: string) => {
    const q = normalize(query);
    if (!q) return collectionPlayers.slice(0, 10);
    const starts = collectionPlayers.filter(
      (cp: CollectionPlayer) => normalize(cp.name).startsWith(q)
    );
    const includes = collectionPlayers.filter(
      (cp: CollectionPlayer) => !starts.includes(cp) && normalize(cp.name).includes(q)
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

  const handleObjectiveInput = (side: TeamSide, key: ObjectiveKey, value: string) => {
    dispatch('updateObjective', { side, key, value });
  };

  // champion helper: select first suggestion on Enter
  const pickFirstChampion = (playerId: string, current: string) => {
    const list = getChampionSuggestions(current);
    if (!list.length) return false;
    handlePlayerInput(playerId, 'champion', list[0].displayName);
    activeSearch = null;
    return true;
  };

  // summoner helper: select first suggestion on Enter
  const pickFirstSummoner = (playerId: string, current: string) => {
    const list = getSummonerSuggestions(current);
    if (!list.length) return false;
    handlePlayerInput(playerId, 'summoner', list[0].name);
    activeSearch = null;
    return true;
  };

  // summoner helper: pick from click
  const pickSummoner = (playerId: string, suggestion: CollectionPlayer) => {
    handlePlayerInput(playerId, 'summoner', suggestion.name);
    activeSearch = null;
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
      Set Team 1 side, enter bans, and fill each roster slot using champ search — in a layout that mirrors the LoL
      scoreboard.
    </p>
  </header>

  <!-- team 1 controls -->
  <div class="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
    <div>
      <p class="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500">Team 1 side</p>
      <select
        class="mt-2 w-[180px] rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
        value={config.team1_side}
        onchange={(event) =>
          handleTeam1Side(
            ((event.currentTarget as HTMLSelectElement).value as 'Blue Side' | 'Red Side') ?? 'Blue Side'
          )
        }
      >
        <option value="Blue Side">Blue Side</option>
        <option value="Red Side">Red Side</option>
      </select>
    </div>
    <p class="text-[11px] text-slate-500">This must match which team was on the left in the real scoreboard.</p>
  </div>

  <!-- team cards -->
  <div class="grid gap-6 lg:grid-cols-2">
    {#each teamOrder as side}
      {@const roster = teamRoster(side)}
      {@const bans = bansFor(side)}
      <div
        class="overflow-hidden rounded-2xl border border-slate-800/70 bg-slate-950/50"
        data-player-count={collectionPlayers.length}
      >
        <div
          class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
            side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
          }`}
        >
          <span>{teamNames[side]}</span>
          <span class="text-[10px] uppercase tracking-[0.3em] text-slate-200/80">{roster.length} players</span>
        </div>

        <div class="px-5 pt-5">
          <p class="mb-3 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500">
            Objectives (manual, 2 × 3)
          </p>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {#each objectiveSlots as obj}
              <label class="flex flex-col gap-1 text-[10px] text-slate-300">
                <span>{obj.label}</span>
                <input
                  type="number"
                  min="0"
                  class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/50 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                  value={objectives[side]?.[obj.key] ?? ''}
                  oninput={(event) =>
                    handleObjectiveInput(side, obj.key, (event.currentTarget as HTMLInputElement).value)
                  }
                />
              </label>
            {/each}
          </div>
        </div>

        <div class="px-5 pb-5 pt-6">
          <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
            <div
              class="grid grid-cols-[34px_minmax(0,1fr)] rounded-md bg-slate-950/10 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500"
            >
              <span class="text-center">#</span>
              <span>Champion / Summoner</span>
            </div>
            <div
              class="rounded-md bg-slate-950/10 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-500"
            >
              Bans
            </div>

            {#each rowsFor(side) as rowIndex}
              {@const player = roster[rowIndex]}
              {@const ban = bans[rowIndex] ?? ''}
              <div
                class="relative grid gap-3 rounded-md border border-slate-800/30 bg-slate-950/20 px-3 py-2"
                style="grid-template-columns: 34px minmax(0,1fr);"
                data-champsearch
              >
                {#if player}
                  <div class="text-center text-[11px] font-semibold text-slate-500">
                    {player.slot.toString().padStart(2, '0')}
                  </div>

                  <!-- champ/summoner block -->
                  <button
                    type="button"
                    onclick={() => handleToggleSwap(player.id)}
                    class={`flex min-w-0 items-center gap-3 rounded-md border px-2 py-2 text-left transition ${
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
                    <div class="flex w-full flex-col gap-1">
                      <!-- champion input -->
                      <input
                        type="text"
                        value={player.champion}
                        placeholder="Champion"
                        class="h-7 w-full rounded-md border border-slate-900/40 bg-slate-950/50 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                        onclick={(event) => {
                          event.stopPropagation();
                          activeSearch = player.id;
                        }}
                        oninput={(event) => {
                          handlePlayerInput(
                            player.id,
                            'champion',
                            (event.currentTarget as HTMLInputElement).value
                          );
                          activeSearch = player.id;
                        }}
                        onkeydown={(event) => {
                          if (activeSearch === player.id && event.key === 'Enter') {
                            const picked = pickFirstChampion(player.id, player.champion);
                            if (picked) {
                              event.preventDefault();
                            }
                          }
                        }}
                        onblur={() => {
                          if (activeSearch === player.id) {
                            activeSearch = null;
                          }
                        }}
                      />

                      <!-- summoner input -->
                      <input
                        type="text"
                        value={player.summoner}
                        placeholder="Summoner"
                        class="h-7 w-full rounded-md border border-slate-900/40 bg-slate-950/50 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
                        onclick={(event) => {
                          event.stopPropagation();
                          activeSearch = `summoner-${player.id}`;
                        }}
                        oninput={(event) => {
                          handlePlayerInput(
                            player.id,
                            'summoner',
                            (event.currentTarget as HTMLInputElement).value
                          );
                          activeSearch = `summoner-${player.id}`;
                        }}
                        onkeydown={(event) => {
                          if (activeSearch === `summoner-${player.id}` && event.key === 'Enter') {
                            const picked = pickFirstSummoner(player.id, player.summoner);
                            if (picked) {
                              event.preventDefault();
                            }
                          }
                        }}
                        onblur={() => {
                          if (activeSearch === `summoner-${player.id}`) {
                            setTimeout(() => {
                              if (activeSearch === `summoner-${player.id}`) {
                                activeSearch = null;
                              }
                            }, 80);
                          }
                        }}
                      />
                    </div>
                  </button>

                  <!-- champion dropdown -->
                  {#if activeSearch === player.id && getChampionSuggestions(player.champion).length}
                    <ul
                      class="absolute left-14 top-[46px] z-[3000] max-h-60 w-[260px] overflow-auto rounded-md border border-slate-700/80 bg-slate-950 shadow-2xl shadow-slate-950/60 scrollbar-theme isolate"
                    >
                      {#each getChampionSuggestions(player.champion) as champ}
                        <li>
                          <button
                            type="button"
                            class="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-slate-800"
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

                  <!-- summoner dropdown -->
                  {#if activeSearch === `summoner-${player.id}` && getSummonerSuggestions(player.summoner).length}
                    <ul
                      class="absolute left-14 top-[74px] z-[3000] max-h-56 w-[260px] overflow-auto rounded-md border border-slate-700/80 bg-slate-950 shadow-2xl shadow-slate-950/60 scrollbar-theme isolate"
                    >
                      {#each getSummonerSuggestions(player.summoner) as sp}
                        <li>
                          <button
                            type="button"
                            class="flex w-full items-center justify-between gap-2 rounded px-2 py-1 hover:bg-slate-800"
                            onclick={() => pickSummoner(player.id, sp)}
                          >
                            <span class="text-[11px] text-slate-50">{sp.name}</span>
                            {#if sp.team}
                              <span class="rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-slate-300">
                                {sp.team}
                              </span>
                            {/if}
                          </button>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                {:else}
                  <div class="text-center text-[11px] font-semibold text-slate-500">
                    {(rowIndex + 1).toString().padStart(2, '0')}
                  </div>
                  <div
                    class="flex items-center justify-center rounded-md border border-dashed border-slate-800/40 text-[11px] text-slate-500"
                  >
                    Empty slot
                  </div>
                {/if}
              </div>

              <!-- bans -->
              <div class="relative" data-champsearch>
                <div
                  class="flex items-center gap-3 rounded-md border border-slate-800/60 bg-slate-950/50 px-3 py-2 pr-9 min-h-[72px]"
                >
                  <ChampionIcon
                    champion={ban}
                    class="h-8 w-8 shrink-0"
                    imageClass="rounded"
                    placeholderClass="text-[9px]"
                  />
                  <input
                    type="text"
                    value={ban}
                    placeholder={`Ban ${rowIndex + 1}`}
                    class="h-7 flex-1 bg-transparent pr-4 text-[11px] text-slate-100 placeholder:text-slate-500 outline-none focus:ring-0"
                    oninput={(event) =>
                      handleBanInput(side, rowIndex, (event.currentTarget as HTMLInputElement).value)
                    }
                    onfocus={() => (activeSearch = `${side}-ban-${rowIndex}`)}
                  />
                </div>
                {#if ban}
                  <button
                    type="button"
                    class="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[12px] text-slate-500 hover:text-pink-400 focus:outline-none focus:ring-1 focus:ring-pink-400"
                    onclick={() => handleBanInput(side, rowIndex, '')}
                  >
                    ×
                  </button>
                {/if}

                {#if activeSearch === `${side}-ban-${rowIndex}` && getChampionSuggestions(ban).length}
                  <ul
                    class="absolute right-0 z-[3000] mt-1 max-h-56 w-[220px] overflow-auto rounded-md border border-slate-700/80 bg-slate-950 shadow-2xl shadow-slate-950/60 p-1 text-[11px] scrollbar-theme isolate"
                  >
                    {#each getChampionSuggestions(ban) as champ}
                      <li>
                        <button
                          type="button"
                          class="flex w-full items-center gap-2 rounded px-2 py-1 hover:bg-slate-800"
                          onclick={() => {
                            handleBanInput(side, rowIndex, champ.displayName);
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
      </div>
    {/each}
  </div>
</section>
