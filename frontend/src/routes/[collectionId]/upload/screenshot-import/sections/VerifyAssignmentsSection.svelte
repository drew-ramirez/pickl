<!-- src/routes/dev/screenshot-import/sections/VerifyAssignmentsSection.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import EditableMatchStats from '$lib/components/matches/EditableMatchStats.svelte';
  import AssignmentToolbar from './_components/verify/AssignmentToolbar.svelte';
  import FirstBloodSelect from './_components/verify/FirstBloodSelect.svelte';
  import ObjectivesVerifyPanel from './_components/verify/ObjectivesVerifyPanel.svelte';
  import PayloadPreviewPanel from './_components/verify/PayloadPreviewPanel.svelte';
  import SaveGamePanel from './_components/verify/SaveGamePanel.svelte';
  import TeamDisplayNameFields from './_components/verify/TeamDisplayNameFields.svelte';
  import type {
    ObjectiveKey,
    PlayerRow,
    TeamObjectives,
    TeamSide,
  } from '../types';
  import type { PlayerLine, TeamSummary } from '$lib/types/matches';

  const props = $props<{
    players: PlayerRow[];
    teamNames: Record<TeamSide, string>;
    teamOrder?: TeamSide[];
    pendingChampionSwap: string | null;
    pendingStatsSwap: string | null;
    editablePlayers: Array<PlayerLine & { id: string; slot: number }>;
    editableTeams: { blue: TeamSummary; red: TeamSummary } | null;
    exportPreview: string;
    copyFeedback: string;
    teamDisplayNames: Record<TeamSide, string>;
    teamObjectives: Record<TeamSide, TeamObjectives>;
    team1Side: 'Blue Side' | 'Red Side';
    tournaments?: Array<{
      tournamentId: string;
      name: string;
      stages?: Array<{ stageId: string; name: string; format?: string }>;
    }>;
    firstBloodId: string | null;
    saveScope: 'pickup' | 'tournament';
    saveTournamentId: string;
    saveTournamentStage: string;
    saveSlug: string;
    saveRunning: boolean;
    saveError: string | null;
    saveSuccess: string | null;
    blockedByUnresolved: boolean;
    advancedOpen?: boolean;
  }>();

  const players = $derived(props.players ?? []);
  const team1Side = $derived(props.team1Side);
  const pendingChampionSwap = $derived(props.pendingChampionSwap);
  const pendingStatsSwap = $derived(props.pendingStatsSwap);
  const editablePlayers = $derived(props.editablePlayers ?? []);
  const editableTeams = $derived(props.editableTeams);
  const exportPreview = $derived(props.exportPreview ?? '');
  const copyFeedback = $derived(props.copyFeedback ?? '');
  const teamDisplayNames = $derived(props.teamDisplayNames);
  const teamObjectives = $derived(props.teamObjectives);
  const tournaments = $derived(props.tournaments ?? []);
  const firstBloodId = $derived(props.firstBloodId ?? null);
  const saveScope = $derived(props.saveScope);
  const saveTournamentId = $derived(props.saveTournamentId ?? '');
  const saveTournamentStage = $derived(props.saveTournamentStage ?? '');
  const saveSlug = $derived(props.saveSlug ?? '');
  const saveRunning = $derived(props.saveRunning ?? false);
  const saveError = $derived(props.saveError ?? null);
  const saveSuccess = $derived(props.saveSuccess ?? null);

  const dispatch = createEventDispatcher<{
    toggleSwap: { id: string };
    toggleStatsSwap: { id: string };
    statChange: { id: string; field: string; value: string | number | boolean };
    copy: void;
    setScope: { scope: 'pickup' | 'tournament' };
    setFirstBlood: { id: string | null };
    setTeamDisplayName: { side: TeamSide; value: string };
    setObjective: { side: TeamSide; key: ObjectiveKey; value: string };
    setTournamentId: { value: string };
    setTournamentStage: { value: string };
    setSlug: { value: string };
    save: void;
    clear: void;
  }>();

  const toggleSwap = (id: string) => {
    dispatch('toggleSwap', { id });
  };

  const toggleStatsSwap = (id: string) => {
    dispatch('toggleStatsSwap', { id });
  };

  const changeStat = (
    id: string,
    field: string,
    value: string | number | boolean,
  ) => {
    dispatch('statChange', { id, field, value });
  };

  const copyPayload = () => dispatch('copy');
  const clearOverrides = () => dispatch('clear');
  const setScope = (scope: 'pickup' | 'tournament') =>
    dispatch('setScope', { scope });
  const setFirstBlood = (id: string | null) =>
    dispatch('setFirstBlood', { id });
  const setTeamDisplayName = (side: TeamSide, value: string) =>
    dispatch('setTeamDisplayName', { side, value });
  const setObjective = (side: TeamSide, key: ObjectiveKey, value: string) =>
    dispatch('setObjective', { side, key, value });
  const setTournamentId = (value: string) =>
    dispatch('setTournamentId', { value });
  const setTournamentStage = (value: string) =>
    dispatch('setTournamentStage', { value });
  const setSlug = (value: string) => dispatch('setSlug', { value });
  const save = () => dispatch('save');
</script>

<section
  class="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-panel)] p-6"
>
  <div class="mb-4 flex flex-wrap items-center gap-3">
    <TeamDisplayNameFields
      {teamDisplayNames}
      {team1Side}
      onSetTeamDisplayName={setTeamDisplayName}
    />
    <FirstBloodSelect
      {players}
      {firstBloodId}
      onSetFirstBlood={setFirstBlood}
    />
  </div>

  <ObjectivesVerifyPanel objectives={teamObjectives} onChange={setObjective} />

  <details
    class="mt-6 rounded-lg border border-[var(--border-default)] p-4"
    open={props.advancedOpen ?? true}
  >
    <summary class="cursor-pointer text-sm font-semibold">
      Advanced correction
    </summary>
    <div class="mt-4">
      <AssignmentToolbar
        {pendingChampionSwap}
        {pendingStatsSwap}
        {exportPreview}
        onClear={clearOverrides}
      />
      {#if editableTeams}
        <EditableMatchStats
          players={editablePlayers}
          teams={editableTeams}
          onChange={(id, field, value) =>
            changeStat(id as string, field as string, value)}
          onSwapPlayer={(id) => toggleSwap(id as string)}
          onSwapStats={(id) => toggleStatsSwap(id as string)}
          pendingPlayerSwap={pendingChampionSwap}
          {pendingStatsSwap}
        />
      {:else}
        <p class="text-sm text-[var(--text-muted)]">
          Load parser output to edit stats.
        </p>
      {/if}
    </div>
  </details>
</section>

<PayloadPreviewPanel {exportPreview} {copyFeedback} onCopy={copyPayload}>
  {#snippet savePanel()}
    <SaveGamePanel
      {tournaments}
      {saveScope}
      {saveTournamentId}
      {saveTournamentStage}
      {saveSlug}
      {saveRunning}
      {saveError}
      {saveSuccess}
      blockedByUnresolved={props.blockedByUnresolved}
      onSetScope={setScope}
      onSetTournamentId={setTournamentId}
      onSetTournamentStage={setTournamentStage}
      onSetSlug={setSlug}
      onSave={save}
    />
  {/snippet}
</PayloadPreviewPanel>
