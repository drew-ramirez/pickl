<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import BracketPreview from './BracketPreview.svelte';
  import DraftBracketControls from './forms/DraftBracketControls.svelte';
  import SeedingModal from './SeedingModal.svelte';
  import SimulatorTeamEditor from './SimulatorTeamEditor.svelte';
  import {
    setCollectionId,
    hasUnsavedResults,
    hasUnsavedRoundRules,
  } from '$lib/stores/bracket';
  import {
    createLiveBracketController,
    type LiveTournamentSummary,
  } from '$lib/controllers/live-bracket-controller';

  type IncomingTournament =
    | LiveTournamentSummary
    | (Omit<LiveTournamentSummary, 'updatedAt'> & { updatedAt?: Date | null });

  const props = $props<{
    data: {
      collection: { collectionId: string; name: string };
      tournaments?: IncomingTournament[];
      viewer?: { isCollectionAdmin?: boolean } | null;
      [key: string]: unknown;
    };
  }>();
  const { data } = props;

  const normalizedTournaments: LiveTournamentSummary[] = (
    data.tournaments ?? []
  ).map(
    (t: IncomingTournament): LiveTournamentSummary => ({
      ...t,
      updatedAt: t.updatedAt
        ? typeof t.updatedAt === 'string'
          ? t.updatedAt
          : t.updatedAt.toISOString()
        : null,
    }),
  );

  const collectionId = data.collection.collectionId;
  const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

  $effect(() => {
    setCollectionId(collectionId);
  });

  type BracketTab = 'simulator' | 'live';
  let activeTab = $state<BracketTab>('simulator');

  const computeTab = (): BracketTab =>
    $page.url.pathname.endsWith('/live') ? 'live' : 'simulator';

  $effect(() => {
    const next = computeTab();
    if (activeTab !== next) {
      activeTab = next;
    }
  });

  const live = createLiveBracketController({
    collectionId,
    initialTournaments: normalizedTournaments,
  });

  const {
    tournaments,
    selectedTournamentId,
    selectedStageId,
    loadTournaments,
    selectTournament,
    saveResults,
    savingResults,
    resultsError,
  } = live;

  let saveStatus = $state<'idle' | 'success' | 'error'>('idle');

  let currentStageId = $state<string | null>(null);
  let activeTournament = $state<LiveTournamentSummary | null>(null);

  let seedingModalOpen = $state(false);
  let openedSeedingForTournament = $state<string | null>(null);

  onMount(() => {
    loadTournaments();

    const handleOpenSettings = () => openSeedingModal();
    window.addEventListener('bracket:open-settings', handleOpenSettings);
    return () =>
      window.removeEventListener('bracket:open-settings', handleOpenSettings);
  });

  let autoSelected = $state(false);
  $effect(() => {
    if (autoSelected) return;
    const list = $tournaments;
    if (!list.length) return;

    const desiredId = $page.url.searchParams.get('tournamentId');
    const initial =
      (desiredId ? list.find((tt) => tt.tournamentId === desiredId) : null) ??
      list[0];
    if (!initial) return;

    autoSelected = true;
    selectTournament(initial.tournamentId, initial.stages[0]?.stageId);
  });

  $effect(() => {
    if (activeTab !== 'live') return;
    const desiredId = $page.url.searchParams.get('tournamentId');
    if (!desiredId) return;

    const current = $selectedTournamentId;
    if (current === desiredId) return;

    const list = $tournaments;
    const match = list.find((tt) => tt.tournamentId === desiredId);
    if (!match) return;

    selectTournament(match.tournamentId, match.stages[0]?.stageId);
  });

  $effect(() => {
    const list = $tournaments;
    const selTid = $selectedTournamentId;
    const selSid = $selectedStageId;

    let t: LiveTournamentSummary | null = null;

    if (Array.isArray(list) && selTid) {
      const found = list.find((tt) => tt.tournamentId === selTid);
      if (found) {
        t = found;
        const stages = found.stages ?? [];
        if (stages.length && !selSid) {
          selectTournament(found.tournamentId, stages[0].stageId);
        }
      }
    }

    activeTournament = t;
    currentStageId = selSid ?? t?.stages?.[0]?.stageId ?? null;
  });

  $effect(() => {
    const shouldOpenSeeding =
      $page.url.searchParams.get('settings') === 'seeding';
    if (!shouldOpenSeeding) {
      openedSeedingForTournament = null;
      return;
    }
    if (activeTab !== 'live' || !activeTournament?.tournamentId) return;
    if (openedSeedingForTournament === activeTournament.tournamentId) return;

    openedSeedingForTournament = activeTournament.tournamentId;
    seedingModalOpen = true;
  });

  function openSeedingModal() {
    seedingModalOpen = true;
  }

  function closeSeedingModal() {
    seedingModalOpen = false;
  }

  async function handleSaveResults() {
    if (!activeTournament) return;
    if ($savingResults) return;
    saveStatus = 'idle';
    try {
      const saved = await saveResults();
      if (saved) {
        saveStatus = 'success';
        setTimeout(() => {
          if (saveStatus === 'success') {
            saveStatus = 'idle';
          }
        }, 3000);
      }
    } catch (err) {
      console.error(err);
      saveStatus = 'error';
    }
  }
</script>

<section class="w-full space-y-8">
  {#if activeTab === 'simulator'}
    <div class="space-y-6">
      <DraftBracketControls />
      <BracketPreview editable={true} />
      <SimulatorTeamEditor tournaments={normalizedTournaments} />
    </div>
  {:else}
    {#if isCollectionAdmin}
      <DraftBracketControls showAdvanced={false} />
    {/if}

    {#if activeTournament}
      <BracketPreview editable={isCollectionAdmin} />
    {/if}
  {/if}

  {#if isCollectionAdmin && activeTab === 'live'}
    <div class="flex w-full justify-end">
      <div class="flex items-center gap-3">
        {#if saveStatus === 'success'}
          <span class="status-chip status-chip--success"
            >Live results saved.</span
          >
        {:else if saveStatus === 'error'}
          <span class="status-chip status-chip--danger"
            >Failed to save results.</span
          >
        {:else if $resultsError}
          <span class="status-chip status-chip--danger">{$resultsError}</span>
        {/if}
        <button
          type="button"
          class="ui-button ui-button--success"
          onclick={handleSaveResults}
          disabled={(!$hasUnsavedResults && !$hasUnsavedRoundRules) ||
            $savingResults ||
            !activeTournament}
        >
          {#if $savingResults}
            Saving...
          {:else}
            Save Live Results
          {/if}
        </button>
      </div>
    </div>
  {/if}
</section>

<SeedingModal
  open={seedingModalOpen}
  tournament={activeTournament}
  {collectionId}
  stageId={currentStageId}
  on:close={closeSeedingModal}
/>
