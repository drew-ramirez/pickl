<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import {
    getFirstRoundMatchups,
    setFirstRoundMatchups,
  } from '$lib/stores/bracket';
  import { saveBracketConfig } from '$lib/utils/bracket-config-api';
  import type { LiveTournamentSummary } from '$lib/controllers/live-bracket-controller';
  import ChevronDown from '$lib/components/icons/ChevronDown.svelte';
  import ModalShell from '$lib/components/system/ModalShell.svelte';

  const dispatch = createEventDispatcher();

  const { open, tournament, collectionId, stageId } = $props<{
    open: boolean;
    tournament: LiveTournamentSummary | null;
    collectionId: string;
    stageId: string | null;
  }>();

  type LiveTeam = NonNullable<LiveTournamentSummary['teams']>[number];

  let visible = $state(open);
  let seedingMatches = $state<
    Array<{ matchId: string; label: string; a: string; b: string }>
  >([]);
  let seedingTeamOptions = $state<Array<{ id: string; name: string }>>([]);
  let seedingError = $state<string | null>(null);
  let saving = $state(false);

  // which dropdown is open, and where
  let openSeedSelect = $state<{
    index: number;
    side: 'a' | 'b';
    placement: 'top' | 'bottom';
  } | null>(null);

  // hydrate whenever parent opens it
  $effect(() => {
    visible = open;
    if (open) {
      initFromTournament();
    } else {
      // reset a bit when closed
      seedingError = null;
      openSeedSelect = null;
      saving = false;
    }
  });

  function initFromTournament() {
    if (!tournament) {
      seedingMatches = [];
      seedingTeamOptions = [];
      seedingError = 'No tournament selected.';
      return;
    }

    const snapshot = getFirstRoundMatchups();
    if (!snapshot.length) {
      seedingMatches = [];
      seedingTeamOptions = [];
      seedingError = 'No first-round matches available for this bracket.';
    } else {
      seedingMatches = snapshot.map((match) => ({
        matchId: match.matchId,
        label: match.label,
        a: match.a ?? 'BYE',
        b: match.b ?? 'BYE',
      }));
      seedingError = null;
    }

    const teams = (tournament.teams ?? []) as LiveTeam[];

    seedingTeamOptions = [
      ...teams.map((team: LiveTeam, index: number) => ({
        id: team.id ?? `team-${index + 1}`,
        name: team.name ?? `Team ${index + 1}`,
      })),
      { id: 'BYE', name: 'BYE' },
    ];
  }

  function closeModal() {
    dispatch('close');
  }

  function updateSeedingMatch(index: number, field: 'a' | 'b', value: string) {
    seedingMatches = seedingMatches.map((entry, i) =>
      i === index ? { ...entry, [field]: value || 'BYE' } : entry,
    );
  }

  async function saveSeeding() {
    const seen = new Set<string>();

    for (const match of seedingMatches) {
      for (const selection of [match.a, match.b]) {
        if (!selection || selection === 'BYE') continue;
        if (seen.has(selection)) {
          seedingError = 'Each team can only appear once in the first round.';
          return;
        }
        seen.add(selection);
      }
    }

    if (!tournament?.tournamentId) {
      seedingError = 'Select a tournament before saving.';
      return;
    }

    const payload = seedingMatches.map((match) => ({
      matchId: match.matchId,
      teamAId: match.a && match.a.length && match.a !== 'BYE' ? match.a : null,
      teamBId: match.b && match.b.length && match.b !== 'BYE' ? match.b : null,
    }));

    saving = true;
    seedingError = null;

    try {
      await saveBracketConfig(fetch, {
        collectionId,
        tournamentId: tournament.tournamentId,
        stageId,
        matchups: payload,
      });

      setFirstRoundMatchups(
        payload.map((match) => ({
          matchId: match.matchId,
          a: match.teamAId ?? 'BYE',
          b: match.teamBId ?? 'BYE',
        })),
      );

      dispatch('close');
      dispatch('saved');
    } catch (err) {
      seedingError =
        err instanceof Error
          ? err.message
          : 'Failed to save first-round matchups.';
    } finally {
      saving = false;
    }
  }

  // open the little menu, decide up/down
  function toggleSeedSelect(index: number, side: 'a' | 'b') {
    if (
      openSeedSelect &&
      openSeedSelect.index === index &&
      openSeedSelect.side === side
    ) {
      openSeedSelect = null;
      return;
    }

    const btn = document.getElementById(`seed-select-${index}-${side}`);
    const scroll = document.getElementById('seeding-scroll');

    let placement: 'top' | 'bottom' = 'bottom';

    if (btn && scroll) {
      const btnRect = btn.getBoundingClientRect();
      const scrollRect = scroll.getBoundingClientRect();
      const spaceBelow = scrollRect.bottom - btnRect.bottom;
      const menuHeight = 210;
      if (spaceBelow < menuHeight) {
        placement = 'top';
      }
    }

    openSeedSelect = { index, side, placement };
  }

  function chooseSeedTeam(index: number, side: 'a' | 'b', value: string) {
    updateSeedingMatch(index, side, value);
    openSeedSelect = null;
  }
</script>

{#if visible}
  {#snippet seedingModalActions()}
    <button
      type="button"
      class="ui-button ui-button--ghost"
      onclick={closeModal}>Cancel</button
    >
    <button
      type="button"
      class="ui-button ui-button--success"
      onclick={saveSeeding}
      disabled={seedingMatches.length === 0 || saving}
      aria-busy={saving}
    >
      {saving ? 'Saving...' : 'Save Matchups'}
    </button>
  {/snippet}
  <ModalShell
    open={visible}
    title="Configure First-Round Matchups"
    description="Assign which teams play in the opening round. Select BYE for empty slots."
    onClose={closeModal}
    class="max-w-3xl"
    actions={seedingModalActions}
  >
    {#if seedingMatches.length === 0}
      <p
        class="rounded-md border border-[var(--border-default)] bg-black/35 px-4 py-3 text-sm text-white/55"
      >
        {seedingError ??
          'No first-round matches are available for this bracket.'}
      </p>
    {:else}
      <div
        id="seeding-scroll"
        class="mt-6 max-h-[55vh] space-y-4 overflow-y-auto pr-1"
      >
        {#each seedingMatches as match, index (match.matchId)}
          <div class="surface-card p-4">
            <p class="text-sm font-semibold text-[var(--color-accent)]">
              {match.label}
            </p>
            <div class="mt-3 grid gap-3 sm:grid-cols-2">
              <label
                class="flex flex-col gap-2 text-xs font-semibold tracking-[0.3em] text-white/45 uppercase"
              >
                <span>Team A</span>
                <div class="relative">
                  <button
                    id={`seed-select-${index}-a`}
                    type="button"
                    class="flex w-full items-center justify-between gap-2 rounded-md border border-[rgba(156,106,255,0.32)] bg-black/40 px-3 py-2 text-sm font-medium text-white hover:border-[var(--color-accent)]"
                    aria-haspopup="listbox"
                    aria-expanded={openSeedSelect &&
                      openSeedSelect.index === index &&
                      openSeedSelect.side === 'a'}
                    onclick={() => toggleSeedSelect(index, 'a')}
                  >
                    <span
                      >{seedingTeamOptions.find((o) => o.id === match.a)
                        ?.name ?? match.a}</span
                    >
                    <ChevronDown
                      class="h-3 w-3 text-[var(--color-accent-soft)]"
                    />
                  </button>

                  {#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'a'}
                    <div
                      role="listbox"
                      tabindex="0"
                      class={`scrollbar-theme absolute z-[3000] max-h-56 w-full overflow-auto rounded-md border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] shadow-xl ${
                        openSeedSelect.placement === 'bottom'
                          ? 'top-full mt-1'
                          : 'bottom-full mb-1'
                      }`}
                    >
                      {#each seedingTeamOptions as option}
                        <button
                          type="button"
                          role="option"
                          aria-selected={option.id === match.a}
                          class={`block w-full px-3 py-2 text-left text-sm ${
                            option.id === match.a
                              ? 'bg-[var(--surface-accent-muted)] font-semibold text-[var(--color-accent)]'
                              : 'text-white/75 hover:bg-[var(--surface-accent-muted)] hover:text-white'
                          }`}
                          onclick={() => chooseSeedTeam(index, 'a', option.id)}
                        >
                          {option.name}
                        </button>
                      {/each}
                    </div>
                  {/if}
                </div>
              </label>

              <label
                class="flex flex-col gap-2 text-xs font-semibold tracking-[0.3em] text-white/45 uppercase"
              >
                <span>Team B</span>
                <div class="relative">
                  <button
                    id={`seed-select-${index}-b`}
                    type="button"
                    class="flex w-full items-center justify-between gap-2 rounded-md border border-[rgba(156,106,255,0.32)] bg-black/40 px-3 py-2 text-sm font-medium text-white hover:border-[var(--color-accent)]"
                    aria-haspopup="listbox"
                    aria-expanded={openSeedSelect &&
                      openSeedSelect.index === index &&
                      openSeedSelect.side === 'b'}
                    onclick={() => toggleSeedSelect(index, 'b')}
                  >
                    <span
                      >{seedingTeamOptions.find((o) => o.id === match.b)
                        ?.name ?? match.b}</span
                    >
                    <ChevronDown
                      class="h-3 w-3 text-[var(--color-accent-soft)]"
                    />
                  </button>

                  {#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'b'}
                    <div
                      role="listbox"
                      tabindex="0"
                      class={`scrollbar-theme absolute z-[3000] max-h-56 w-full overflow-auto rounded-md border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] shadow-xl ${
                        openSeedSelect.placement === 'bottom'
                          ? 'top-full mt-1'
                          : 'bottom-full mb-1'
                      }`}
                    >
                      {#each seedingTeamOptions as option}
                        <button
                          type="button"
                          role="option"
                          aria-selected={option.id === match.b}
                          class={`block w-full px-3 py-2 text-left text-sm ${
                            option.id === match.b
                              ? 'bg-[var(--surface-accent-muted)] font-semibold text-[var(--color-accent)]'
                              : 'text-white/75 hover:bg-[var(--surface-accent-muted)] hover:text-white'
                          }`}
                          onclick={() => chooseSeedTeam(index, 'b', option.id)}
                        >
                          {option.name}
                        </button>
                      {/each}
                    </div>
                  {/if}
                </div>
              </label>
            </div>
          </div>
        {/each}
      </div>
    {/if}

    {#if seedingError}
      <p class="mt-4 text-sm text-rose-300">{seedingError}</p>
    {/if}
  </ModalShell>
{/if}
