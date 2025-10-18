<script lang="ts">
	import { config, setSeriesForRound, bracket } from '$lib/stores/bracket';
	import { derived, get } from 'svelte/store';

	const series = [
		{ id: 'bo1', label: 'Best-of-1' },
		{ id: 'bo3', label: 'Best-of-3' },
		{ id: 'bo5', label: 'Best-of-5' }
	] as const;

	// For single/double elimination, rounds = numeric. Swiss has no per-round Bo.
	const maxRounds = derived(bracket, ($b) => $b.rounds);

	function applyAll(s: 'bo1' | 'bo3' | 'bo5') {
		const r = get(maxRounds);
		const map = Object.fromEntries(Array.from({ length: r }).map((_, i) => [i + 1, s]));
		config.update((c) => ({ ...c, bestOfByRound: map }));
	}
</script>

<div class="rounded-xl border border-white/5 bg-white/[0.02] p-3">
	{#if $maxRounds > 0}
		<div class="flex flex-wrap items-center gap-2">
			<span class="text-xs uppercase tracking-wide text-white/60">Round Rules</span>

			{#each Array.from({ length: $maxRounds }) as _, i}
				<div class="ml-2 flex items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1">
					<span class="text-xs">Round {i + 1}</span>
					<select
						class="rounded bg-white/[0.08] px-1.5 py-1 text-xs"
						on:change={(e: any) => setSeriesForRound(i + 1, e.target.value)}
					>
						{#each series as s}
							<option value={s.id} selected={$config.bestOfByRound[i + 1] === s.id}
								>{s.label}</option
							>
						{/each}
					</select>
				</div>
			{/each}

			<div class="flex-1"></div>
			<button class="rounded-md bg-white/[0.06] px-2 py-1 text-xs" on:click={() => applyAll('bo3')}>
				Apply default to all
			</button>
		</div>
	{:else}
		<div class="text-xs text-white/60">Swiss stage: per-round series uses the global default.</div>
	{/if}
</div>
