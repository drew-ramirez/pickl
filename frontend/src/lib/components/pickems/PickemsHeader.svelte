<script lang="ts">
  export let selectedTournamentName: string | null | undefined;
  export let isSaving: boolean;
  export let saveError: string | null;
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

  <div class="text-xs text-slate-500 md:text-right">
    {#if saveError}
      <span class="rounded-full bg-red-500/10 px-2 py-0.5 text-red-300">
        Failed to save. Changes will retry automatically.
      </span>
    {:else if isSaving}
      <span class="rounded-full bg-indigo-500/10 px-2 py-0.5 text-indigo-200">Saving…</span>
    {:else}
      <span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400">
        Selections save automatically.
      </span>
    {/if}
  </div>
</header>
