<script lang="ts">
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
		<p class="text-xs font-semibold text-zinc-500">Step 4</p>
		<h2 class="text-xl font-semibold text-[var(--text-default)]">Verify parser assignments</h2>
		<p class="text-xs text-[var(--text-muted)]">
			Use swaps or inline edits to fix any mismatched champion/summoner pairs or stat columns.
		</p>
	</div>
	<div class="flex flex-col items-end gap-2">
		{#if pendingChampionSwap || pendingStatsSwap}
			<span
				class="rounded-md border border-amber-500/50 bg-amber-50 px-3 py-1 text-xs text-amber-800"
			>
				{#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
				{#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
			</span>
		{/if}
		<button
			type="button"
			class="ui-button ui-button--ghost min-h-8 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50"
			onclick={onClear}
			disabled={!exportPreview}
		>
			Clear all edits
		</button>
	</div>
</header>
