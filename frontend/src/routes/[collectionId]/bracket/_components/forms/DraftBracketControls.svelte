<script lang="ts">
  import {
    bracket,
    config,
    setFormat,
    setTeamCount,
    shuffleTeams,
    setSeriesForRound,
  } from '$lib/stores/bracket';
  import { derived, get } from 'svelte/store';
  import { onMount, tick } from 'svelte';
  import ChevronDown from '$lib/components/icons/ChevronDown.svelte';

  type FormatId = 'single' | 'double' | 'swiss';
  const teamCaps: Record<FormatId, number> = {
    single: 16,
    double: 8,
    swiss: 16,
  };

  const formats: Array<{ id: FormatId; label: string }> = [
    { id: 'single', label: 'Single Elim' },
    { id: 'double', label: 'Double Elim' },
    { id: 'swiss', label: 'Swiss' },
  ];

  const series = [
    { id: 'bo1', label: 'Best-of-1' },
    { id: 'bo3', label: 'Best-of-3' },
    { id: 'bo5', label: 'Best-of-5' },
  ] as const;

  type SeriesId = (typeof series)[number]['id'];
  const labelById = Object.fromEntries(
    series.map((s) => [s.id, s.label]),
  ) as Record<SeriesId, string>;

  const MIN_TEAMS = 4;

  export let showAdvanced = true;

  let teams = get(bracket).teams.length;
  let format: FormatId = get(bracket).format;

  $: maxTeams = teamCaps[format];
  function clampTeams(n: number, cap = maxTeams) {
    return Math.max(MIN_TEAMS, Math.min(n, cap));
  }

  function onFormat(f: FormatId) {
    format = f;
    setFormat(f);
    const cap = teamCaps[f];
    if (teams > cap) {
      const next = clampTeams(teams, cap);
      teams = next;
      setTeamCount(next);
    }
  }

  function onTeams(n: number) {
    const next = clampTeams(n);
    teams = next;
    setTeamCount(next);
  }

  $: {
    const capped = clampTeams(teams);
    if (teams !== capped) {
      teams = capped;
      setTeamCount(capped);
    }
  }

  const maxRounds = derived(bracket, ($b) => $b.rounds);

  /* ------------------ dropdown: Round Rules (per round) ------------------ */
  let rrOpen: Record<number, boolean> = {};
  let rrActiveIdx: Record<number, number> = {};

  function currentIdxForRound(r: number): number {
    const id = (get(config).bestOfByRound?.[r] ??
      get(config).seriesDefault) as SeriesId;
    const idx = series.findIndex((s) => s.id === id);
    return idx >= 0 ? idx : 0;
  }
  function openRR(r: number) {
    rrActiveIdx[r] = currentIdxForRound(r);
    rrOpen[r] = true;
  }
  async function openRRAndFocus(r: number) {
    openRR(r);
    await tick();
    (
      document.getElementById(`rr-listbox-${r}`) as HTMLDivElement | null
    )?.focus();
  }
  function closeRR(r: number) {
    rrOpen[r] = false;
  }
  function chooseRR(r: number, id: SeriesId) {
    setSeriesForRound(r, id);
    closeRR(r);
  }

  function onRRButtonKey(r: number, e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openRRAndFocus(r);
    }
  }
  function onRRListKey(r: number, e: KeyboardEvent) {
    if (!rrOpen[r]) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      rrActiveIdx[r] = ((rrActiveIdx[r] ?? 0) + 1) % series.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      rrActiveIdx[r] =
        ((rrActiveIdx[r] ?? 0) - 1 + series.length) % series.length;
    } else if (e.key === 'Enter') {
      e.preventDefault();
      chooseRR(r, series[rrActiveIdx[r] ?? 0].id);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      closeRR(r);
    }
  }

  /* ------------------ Click-outside for all popovers ------------------ */
  function onDocPointer(e: PointerEvent) {
    const t = e.target as HTMLElement;
    if (!t.closest('[data-popover]')) {
      for (const k in rrOpen) rrOpen[k as unknown as number] = false;
    }
  }
  onMount(() => {
    document.addEventListener('pointerdown', onDocPointer);
    return () => document.removeEventListener('pointerdown', onDocPointer);
  });
</script>

{#if showAdvanced || $maxRounds > 0}
  <div class="surface-card p-5">
    <div class="flex flex-wrap items-center gap-4">
      {#if showAdvanced}
        <div
          class="flex items-center gap-1 rounded-md border border-[rgba(185,185,185,0.2)] bg-black/30 p-1"
        >
          {#each formats as f}
            <button
              type="button"
              onclick={() => onFormat(f.id)}
              class={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                format === f.id
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-black shadow-[0_0_12px_rgba(97,1,255,0.3)]'
                  : 'border-transparent text-white/60 hover:border-[var(--border-strong)] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          {/each}
        </div>

        <div
          class="hidden h-6 w-px bg-[var(--border-default)] sm:block"
          aria-hidden="true"
        ></div>

        <div class="flex items-center gap-3">
          <label
            class="flex items-center gap-2 text-xs font-semibold text-white/60"
          >
            <span>Teams</span>
            <input
              type="range"
              min={MIN_TEAMS}
              max={maxTeams}
              step="1"
              bind:value={teams}
              oninput={(e: Event) =>
                onTeams(
                  Number.parseInt((e.target as HTMLInputElement).value, 10),
                )}
              class="team-slider h-1 w-48 appearance-none"
            />
          </label>
          <span
            class="rounded-md border border-[rgba(156,106,255,0.32)] bg-black/35 px-2 py-1 text-xs text-white tabular-nums"
          >
            {teams}
          </span>
          <button
            type="button"
            onclick={shuffleTeams}
            class="rounded-md border border-[rgba(156,106,255,0.32)] bg-[var(--surface-accent-muted)] px-3 py-1 text-xs font-semibold text-white hover:border-[var(--color-accent)]"
          >
            Shuffle
          </button>
        </div>
      {/if}

      {#if showAdvanced && $maxRounds > 0}
        <div
          class="hidden h-6 w-px bg-[var(--border-default)] sm:block"
          aria-hidden="true"
        ></div>
      {/if}

      {#if $maxRounds > 0}
        <div
          class={`flex min-w-0 flex-wrap items-center gap-3 ${showAdvanced ? 'lg:ml-auto' : ''}`}
        >
          <span class="text-xs font-semibold text-[var(--color-accent)]">
            Round Rules
          </span>

          {#each Array.from({ length: $maxRounds }) as _, i}
            {#key i}
              <div
                class="flex items-center gap-2"
                data-popover={`round-${i + 1}`}
              >
                <span class="text-xs font-semibold text-white"
                  >Round {i + 1}</span
                >

                <div class="relative">
                  <button
                    id={`rr-trigger-${i + 1}`}
                    type="button"
                    class="inline-flex items-center gap-2 rounded-md border border-[rgba(156,106,255,0.32)] bg-black/35 px-2 py-1 text-xs font-semibold text-white hover:border-[var(--color-accent)]"
                    aria-haspopup="listbox"
                    aria-expanded={!!rrOpen[i + 1]}
                    aria-controls={`rr-listbox-${i + 1}`}
                    onclick={() =>
                      rrOpen[i + 1] ? closeRR(i + 1) : openRRAndFocus(i + 1)}
                    onkeydown={(e) => onRRButtonKey(i + 1, e)}
                  >
                    {labelById[
                      ($config.bestOfByRound[i + 1] ??
                        $config.seriesDefault) as SeriesId
                    ]}
                    <ChevronDown
                      class="h-3 w-3 text-[var(--color-accent-soft)]"
                    />
                  </button>

                  {#if rrOpen[i + 1]}
                    <div
                      id={`rr-listbox-${i + 1}`}
                      role="listbox"
                      tabindex="-1"
                      onkeydown={(e) => onRRListKey(i + 1, e)}
                      class="scrollbar-theme absolute z-[3000] mt-1 max-h-60 w-40 overflow-auto rounded-md border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] shadow-xl"
                      aria-activedescendant={`rr-${i + 1}-${series[rrActiveIdx[i + 1] ?? 0].id}`}
                    >
                      {#each series as s, j}
                        <button
                          id={`rr-${i + 1}-${s.id}`}
                          role="option"
                          type="button"
                          aria-selected={$config.bestOfByRound[i + 1] === s.id}
                          class={`block w-full cursor-pointer px-3 py-2 text-left text-xs ${
                            (rrActiveIdx[i + 1] ?? 0) === j
                              ? 'bg-[var(--surface-accent-muted)] text-[var(--color-accent)]'
                              : 'text-white/75 hover:bg-[var(--surface-accent-muted)] hover:text-white'
                          } ${$config.bestOfByRound[i + 1] === s.id ? 'font-semibold' : ''}`}
                          onmouseenter={() => (rrActiveIdx[i + 1] = j)}
                          onclick={() => chooseRR(i + 1, s.id)}
                        >
                          {s.label}
                        </button>
                      {/each}
                    </div>
                  {/if}
                </div>
              </div>
            {/key}
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .team-slider {
    height: 0.5rem;
    border-radius: 9999px;
    background: var(--surface-panel-strong);
    border: 1px solid var(--border-default);
  }

  .team-slider::-webkit-slider-thumb {
    appearance: none;
    height: 1.1rem;
    width: 1.1rem;
    margin-top: -0.3rem;
    border-radius: 9999px;
    background: var(--color-accent);
    border: 2px solid var(--text-default);
    cursor: pointer;
  }

  .team-slider::-moz-range-thumb {
    height: 1.1rem;
    width: 1.1rem;
    margin-top: 0;
    border-radius: 9999px;
    background: var(--color-accent);
    border: 2px solid var(--text-default);
    cursor: pointer;
  }

  .team-slider::-webkit-slider-runnable-track,
  .team-slider::-moz-range-track {
    height: 0.5rem;
    border-radius: 9999px;
    background: transparent;
  }
</style>
