<script lang="ts">
  import Notice from '$lib/components/system/Notice.svelte';

  const props = $props<{
    pendingChampionSwap: string | null;
    pendingStatsSwap: string | null;
    exportPreview: string;
    onClear: () => void;
  }>();

  const pendingChampionSwap = $derived(props.pendingChampionSwap);
  const pendingStatsSwap = $derived(props.pendingStatsSwap);
  const exportPreview = $derived(props.exportPreview ?? '');
  const onClear = $derived(props.onClear);
</script>

<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
  <div>
    <p class="text-xs font-semibold text-[var(--text-subtle)]">Step 4</p>
    <h2 class="text-xl font-semibold text-[var(--text-default)]">
      Verify parser assignments
    </h2>
    <p class="text-xs text-[var(--text-muted)]">
      Use swaps or inline edits to fix any mismatched champion/summoner pairs or
      stat columns.
    </p>
  </div>
  <div class="flex flex-col items-end gap-2">
    {#if pendingChampionSwap || pendingStatsSwap}
      <Notice tone="warning" class="px-3 py-1 text-xs">
        {#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
        {#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
      </Notice>
    {/if}
    <button
      type="button"
      class="ui-button ui-button--ghost ui-button--sm"
      onclick={onClear}
      disabled={!exportPreview}
    >
      Clear all edits
    </button>
  </div>
</header>
