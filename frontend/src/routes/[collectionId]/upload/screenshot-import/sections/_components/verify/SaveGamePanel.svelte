<script lang="ts">
  import Notice from '$lib/components/system/Notice.svelte';
  import { formatStageLabel } from '../../../../../_components/workspace-shell/workspace-shell-helpers';

  type TournamentOption = {
    tournamentId: string;
    name: string;
    stages?: Array<{ stageId: string; name: string; format?: string }>;
  };

  const props = $props<{
    tournaments: TournamentOption[];
    saveScope: 'pickup' | 'tournament';
    saveTournamentId: string;
    saveTournamentStage: string;
    saveSlug: string;
    saveRunning: boolean;
    saveError: string | null;
    saveSuccess: string | null;
    blockedByUnresolved: boolean;
    onSetScope: (scope: 'pickup' | 'tournament') => void;
    onSetTournamentId: (value: string) => void;
    onSetTournamentStage: (value: string) => void;
    onSetSlug: (value: string) => void;
    onSave: () => void;
  }>();

  const tournaments = $derived(props.tournaments ?? []);
  const saveScope = $derived(props.saveScope);
  const saveTournamentId = $derived(props.saveTournamentId ?? '');
  const saveTournamentStage = $derived(props.saveTournamentStage ?? '');
  const saveSlug = $derived(props.saveSlug ?? '');
  const saveRunning = $derived(props.saveRunning ?? false);
  const saveError = $derived(props.saveError ?? null);
  const saveSuccess = $derived(props.saveSuccess ?? null);
  const blockedByUnresolved = $derived(props.blockedByUnresolved ?? false);
  const onSetScope = $derived(props.onSetScope);
  const onSetTournamentId = $derived(props.onSetTournamentId);
  const onSetTournamentStage = $derived(props.onSetTournamentStage);
  const onSetSlug = $derived(props.onSetSlug);
  const onSave = $derived(props.onSave);

  const selectedTournament = $derived(
    tournaments.find(
      (t: TournamentOption) => t.tournamentId === saveTournamentId,
    ) ?? null,
  );
  const stageOptions = $derived<NonNullable<TournamentOption['stages']>>(
    selectedTournament?.stages ?? [],
  );
  const selectedStage = $derived(
    stageOptions.find((stage) => stage.stageId === saveTournamentStage) ?? null,
  );
  const finalNamePreview = $derived(
    saveScope === 'tournament'
      ? selectedTournament && selectedStage
        ? `${selectedTournament.name} - ${formatStageLabel(selectedStage)}`
        : 'Select a tournament and bracket type'
      : saveSlug.trim().length
        ? `Inhouse - ${saveSlug.trim()}`
        : 'Inhouse match',
  );
</script>

<div
  class="mt-4 grid gap-4 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4 md:grid-cols-[220px_1fr] md:items-end"
>
  <div class="space-y-3">
    <div class="space-y-1">
      <label
        for="save-scope"
        class="text-[10px] font-semibold text-[var(--text-subtle)]"
        >Category</label
      >
      <select
        id="save-scope"
        class="ui-select w-full"
        value={saveScope}
        onchange={(event) =>
          onSetScope(
            ((event.currentTarget as HTMLSelectElement).value as
              | 'pickup'
              | 'tournament') ?? 'pickup',
          )}
      >
        <option value="pickup">Inhouse</option>
        <option value="tournament">Tournament</option>
      </select>
    </div>

    <div class="space-y-1">
      <label
        for="save-slug"
        class="text-[10px] font-semibold text-[var(--text-subtle)]"
        >Name / Title</label
      >
      <input
        id="save-slug"
        type="text"
        value={saveSlug}
        placeholder="Name"
        class="ui-input w-full"
        oninput={(event) =>
          onSetSlug((event.currentTarget as HTMLInputElement).value)}
      />
    </div>
  </div>

  <div class="grid gap-3 md:grid-cols-3">
    <div class="space-y-1">
      <label
        for="save-tournament"
        class="text-[10px] font-semibold text-[var(--text-subtle)]"
      >
        Tournament
      </label>
      <select
        id="save-tournament"
        class="ui-select w-full disabled:opacity-60"
        disabled={saveScope !== 'tournament'}
        value={saveTournamentId}
        onchange={(event) =>
          onSetTournamentId((event.currentTarget as HTMLSelectElement).value)}
      >
        <option value="">Select tournament</option>
        {#each tournaments as tournament}
          <option value={tournament.tournamentId}>{tournament.name}</option>
        {/each}
      </select>
    </div>
    <div class="space-y-1">
      <label
        for="save-stage"
        class="text-[10px] font-semibold text-[var(--text-subtle)]"
      >
        Bracket Type
      </label>
      <select
        id="save-stage"
        class="ui-select w-full disabled:opacity-60"
        disabled={saveScope !== 'tournament' || !stageOptions.length}
        value={saveTournamentStage}
        onchange={(event) =>
          onSetTournamentStage(
            (event.currentTarget as HTMLSelectElement).value,
          )}
      >
        <option value=""
          >{stageOptions.length ? 'Select stage' : 'No stages'}</option
        >
        {#each stageOptions as stage}
          <option value={stage.stageId}>{formatStageLabel(stage)}</option>
        {/each}
      </select>
    </div>
    <div
      class="rounded-[8px] border border-[var(--border-default)] bg-black/25 px-3 py-2"
    >
      <p class="text-[10px] font-semibold text-[var(--text-subtle)] uppercase">
        Saved as
      </p>
      <p class="mt-1 text-sm font-semibold text-[var(--text-default)]">
        {finalNamePreview}
      </p>
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-3 md:col-span-2">
    <button
      type="button"
      class="ui-button ui-button--success"
      onclick={onSave}
      disabled={saveRunning || blockedByUnresolved}
    >
      {saveRunning ? 'Saving...' : 'Save to collection'}
    </button>
    {#if blockedByUnresolved}
      <Notice tone="warning" role="status" class="min-w-[18rem] flex-1">
        Review or correct every player champion and ban before saving.
      </Notice>
    {/if}
    {#if saveError}
      <Notice tone="danger" role="alert" class="min-w-[18rem] flex-1">
        {saveError}
      </Notice>
    {:else if saveSuccess}
      <Notice tone="success" role="status" class="min-w-[18rem] flex-1">
        {saveSuccess}
      </Notice>
    {/if}
  </div>
</div>
