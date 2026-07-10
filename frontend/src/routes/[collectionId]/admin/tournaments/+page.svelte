<script lang="ts">
  import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
  import type { PageData } from './$types';
  import { formatStageLabel } from '../../_components/workspace-shell/workspace-shell-helpers';

  type Tournament = PageData['tournaments'][number];

  const { data } = $props<{ data: PageData }>();

  let closeAtByTournament = $state<Record<string, string | null>>({
    ...(data.pickemsCloseAtByTournament ?? {}),
  });
  let activePickemsTournament = $state<Tournament | null>(null);

  function stagesFor(tournament: Tournament) {
    return tournament.stages?.length
      ? tournament.stages
      : [{ stageId: 'main', name: 'Main Stage', format: 'single-elim' }];
  }

  function firstStageId(tournament: Tournament): string {
    return stagesFor(tournament)[0]?.stageId ?? 'main';
  }

  function tournamentScope(tournament: Tournament): string {
    return `tournament:${tournament.tournamentId}:${firstStageId(tournament)}`;
  }

  function query(params: Record<string, string>): string {
    return new URLSearchParams(params).toString();
  }

  function pickemsHref(tournament: Tournament, suffix = ''): string {
    return `/${data.collectionId}/dashboard/pickems${suffix}?${query({
      scope: tournamentScope(tournament),
    })}`;
  }

  function bracketHref(tournament: Tournament, settings = false): string {
    const params: Record<string, string> = {
      tournamentId: tournament.tournamentId,
    };
    if (settings) params.settings = 'seeding';
    return `/${data.collectionId}/bracket/live?${query(params)}`;
  }

  function draftHref(tournament: Tournament): string {
    return `/${data.collectionId}/draft?${query({
      mode: 'tournament',
      tournamentId: tournament.tournamentId,
    })}`;
  }

  function formatLock(value: string | null | undefined): string {
    if (!value) return "No Pick'Ems lock set";
    const date = new Date(value);
    return Number.isFinite(date.valueOf())
      ? `Locks ${date.toLocaleString()}`
      : "No Pick'Ems lock set";
  }

  function formatUpdated(value: string | Date | null | undefined): string {
    if (!value) return 'Not updated yet';
    const date = new Date(value);
    return Number.isFinite(date.valueOf())
      ? `Updated ${date.toLocaleDateString()}`
      : 'Not updated yet';
  }

  function openPickemsSettings(tournament: Tournament) {
    activePickemsTournament = tournament;
  }

  function closePickemsSettings() {
    activePickemsTournament = null;
  }
</script>

<section class="space-y-4">
  <h1 class="sr-only">Tournaments</h1>

  {#if data.tournaments.length === 0}
    <section
      class="ui-panel p-8 text-center"
      aria-label="Tournament management"
    >
      <p class="text-sm font-semibold text-[var(--text-default)]">
        No tournaments yet.
      </p>
      <p class="mt-1 text-sm text-[var(--text-muted)]">
        Create one from the draft board after teams are ready.
      </p>
      <a
        class="ui-button mt-4 inline-flex"
        href={`/${data.collectionId}/draft?mode=tournament`}
      >
        Open Draft Board
      </a>
    </section>
  {:else}
    <ul class="space-y-3" aria-label="Tournament management">
      {#each data.tournaments as tournament (tournament.tournamentId)}
        <li class="ui-panel overflow-hidden">
          <div
            class="section-header flex flex-col gap-3 border-b border-[var(--border-default)] px-5 py-4 lg:flex-row lg:items-start lg:justify-between"
          >
            <div class="min-w-0">
              <h2
                class="truncate text-base font-semibold text-[var(--text-default)]"
              >
                {tournament.name}
              </h2>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                {#each stagesFor(tournament) as stage}
                  <span class="status-chip">{formatStageLabel(stage)}</span>
                {/each}
              </div>
            </div>
            <div class="flex shrink-0 flex-wrap gap-2 lg:justify-end">
              <span class="status-chip"
                >{tournament.teams?.length ?? 0} teams</span
              >
              {#if data.canEditPickems}
                <span class="status-chip">
                  {formatLock(closeAtByTournament[tournament.tournamentId])}
                </span>
              {/if}
            </div>
          </div>

          <div
            class="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
          >
            <div class="min-w-0">
              <p class="font-mono text-xs text-[var(--text-subtle)]">
                {tournament.tournamentId}
              </p>
              {#if tournament.description}
                <p class="mt-2 max-w-3xl text-sm text-[var(--text-muted)]">
                  {tournament.description}
                </p>
              {/if}
              <p class="mt-2 text-xs text-[var(--text-subtle)]">
                {formatUpdated(tournament.updatedAt)}
              </p>
            </div>

            <div class="flex flex-wrap gap-2 lg:max-w-[34rem] lg:justify-end">
              {#if data.canEditPickems}
                <button
                  type="button"
                  class="ui-button"
                  onclick={() => openPickemsSettings(tournament)}
                >
                  Update Pick'Ems
                </button>
                <a
                  class="ui-button ui-button--ghost"
                  href={pickemsHref(tournament)}
                >
                  Open Pick'Ems
                </a>
                <a
                  class="ui-button ui-button--ghost"
                  href={pickemsHref(tournament, '/status')}
                >
                  Status
                </a>
                <a
                  class="ui-button ui-button--ghost"
                  href={pickemsHref(tournament, '/leaderboard')}
                >
                  Leaderboard
                </a>
              {/if}

              {#if data.canEditBrackets}
                <a
                  class="ui-button ui-button--ghost"
                  href={bracketHref(tournament)}
                >
                  Update Bracket
                </a>
                <a
                  class="ui-button ui-button--ghost"
                  href={bracketHref(tournament, true)}
                >
                  Reorganize Bracket
                </a>
                <a
                  class="ui-button ui-button--ghost"
                  href={draftHref(tournament)}
                >
                  Draft Board
                </a>
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<PickemsSettingsModal
  open={Boolean(activePickemsTournament)}
  collectionId={data.collectionId}
  tournamentId={activePickemsTournament?.tournamentId ?? null}
  tournamentName={activePickemsTournament?.name ?? null}
  currentCloseAt={activePickemsTournament
    ? (closeAtByTournament[activePickemsTournament.tournamentId] ?? null)
    : null}
  onClose={closePickemsSettings}
  onComplete={(next: string | null) => {
    if (!activePickemsTournament) return;
    closeAtByTournament = {
      ...closeAtByTournament,
      [activePickemsTournament.tournamentId]: next,
    };
  }}
/>
