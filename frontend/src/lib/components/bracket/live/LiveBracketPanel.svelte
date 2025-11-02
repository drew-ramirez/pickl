<script lang="ts">
	import type { LiveTournamentSummary } from '$lib/controllers/live-bracket-controller';
	import { createEventDispatcher } from 'svelte';

	export let activeTournament: LiveTournamentSummary | null = null;
export let currentStageId: string | null = null;
export let onStageChange: (event: Event) => void = () => {};

	const dispatch = createEventDispatcher<{ configure: void }>();
	const emitConfigure = () => dispatch('configure');
</script>

<div class="flex flex-wrap items-center gap-2">
	{#if activeTournament && activeTournament.stages?.length > 1}
		<label class="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
			<span>Stage</span>
			<select
				class="rounded-full border border-slate-800 bg-slate-900/80 px-4 py-1.5 text-xs font-semibold text-slate-200 focus:border-pink-500/60 focus:outline-none"
				on:change={onStageChange}
				value={currentStageId ?? ''}
			>
				{#each activeTournament.stages as stage}
					<option value={stage.stageId}>{stage.name}</option>
				{/each}
			</select>
		</label>
	{/if}

</div>
