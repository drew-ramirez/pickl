<script lang="ts">
  type LeagueOption = { tournamentId: string; name: string };

  export let tournaments: LeagueOption[];
  export let selectedTournamentId: string | null;
  export let canEdit: boolean;
  export let templateAvailable: boolean;
  export let isSaving: boolean;
  export let saveSuccess: boolean;
  export let dirty: boolean;
  export let saveError: string | null;
  export let hasSelections: boolean;
  export let onSave: () => void;
  export let onSelectTournament: (id: string | null) => void;
  export let selectedTournamentName: string | null | undefined;
</script>

<header
  class="flex flex-col gap-4 border-b border-slate-900/60 pb-4 md:flex-row md:items-end md:justify-between"
>
  <div class="space-y-2">
    <h2 class="text-2xl font-semibold text-slate-100">Pick&#39;Ems</h2>
    <p class="text-sm text-slate-400">
      {#if selectedTournamentName}
        Submit your predictions for {selectedTournamentName}. Changes are saved per collection and tournament.
      {:else}
        Select a tournament to start submitting your predictions.
      {/if}
    </p>
  </div>

  <div class="flex flex-col gap-3 md:flex-row md:items-center">
    <label class="flex flex-col text-xs tracking-wide text-slate-500 uppercase">
      <span class="mb-1">Tournament</span>
      <select
        class="min-w-[14rem] rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200"
        onchange={(e) => onSelectTournament((e.currentTarget.value || null) as string | null)}
        disabled={tournaments.length === 0}
        value={selectedTournamentId ?? ''}
      >
        {#if tournaments.length === 0}
          <option value="">No tournaments available</option>
        {:else}
          {#each tournaments as t}
            <option value={t.tournamentId}>{t.name}</option>
          {/each}
        {/if}
      </select>
    </label>

    <div class="flex flex-col items-start gap-2 md:items-end">
      <button
        class="rounded-md border border-emerald-500/50 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
        type="button"
        onclick={onSave}
        disabled={!canEdit || !templateAvailable || !selectedTournamentId || isSaving || !dirty}
      >
        {#if isSaving}
          Saving...
        {:else if saveSuccess && !dirty}
          Saved
        {:else}
          Save Picks
        {/if}
      </button>

      <div class="flex items-center gap-2 text-xs text-slate-500">
        {#if saveError}
          <span class="rounded-full bg-red-500/10 px-2 py-0.5 text-red-300">{saveError}</span>
        {:else if saveSuccess && !dirty}
          <span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-300">Picks saved</span>
        {:else if dirty}
          <span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-200">Unsaved changes</span>
        {:else if hasSelections}
          <span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400">All changes saved</span>
        {:else}
          <span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400">No predictions yet</span>
        {/if}
      </div>
    </div>
  </div>
</header>
