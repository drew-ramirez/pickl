<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { RoundChip, SeriesId, SeriesOption } from '$lib/components/bracket/types';

	const dispatch = createEventDispatcher<{
		overrideChange: { key: string; value: SeriesId };
		applyToAll: void;
		resetOverrides: void;
	}>();

	export let chips: RoundChip[] = [];
	export let availableSeries: SeriesOption[] = [];

	const handleOverrideChange = (key: string, event: Event) => {
		const select = event.currentTarget as HTMLSelectElement;
		dispatch('overrideChange', { key, value: select.value as SeriesId });
	};
</script>

<div class="rulesbar">
	<div class="rulesbar-left">
		<span class="rulesbar-label">Round rules</span>
		<div class="chip-scroll">
			{#each chips as chip}
				<div class="round-chip" title={`Default ${chip.fallbackLabel}`}>
					<span class="chip-title">{chip.title}</span>
					<select
						class="chip-select"
						value={chip.current}
						on:change={(event) => handleOverrideChange(chip.key, event)}
					>
						{#each availableSeries as option}
							<option value={option.id}>{option.label}</option>
						{/each}
					</select>
				</div>
			{/each}
		</div>
	</div>
	<div class="rulesbar-actions">
		<button type="button" class="ghost" on:click={() => dispatch('applyToAll')}>
			Apply default to all
		</button>
		<button type="button" class="ghost" on:click={() => dispatch('resetOverrides')}>
			Reset overrides
		</button>
	</div>
</div>

<style>
	.rulesbar {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.75rem;
		align-items: center;
		padding: 0.9rem 1.25rem;
		border-radius: 1rem;
		background: rgba(10, 18, 30, 0.88);
		border: 1px solid rgba(56, 189, 248, 0.18);
	}

	.rulesbar-left {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		min-width: 0;
	}

	.rulesbar-label {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.22em;
		color: rgba(191, 219, 254, 0.85);
	}

	.chip-scroll {
		display: flex;
		gap: 0.5rem;
		overflow: auto;
		padding-bottom: 0.2rem;
	}

	.round-chip {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.35rem 0.5rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.6);
		border-radius: 0.75rem;
	}

	.chip-title {
		font-size: 0.75rem;
		color: #e2e8f0;
		white-space: nowrap;
	}

	.chip-select {
		border-radius: 0.5rem;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(8, 14, 24, 0.8);
		color: #e2e8f0;
		font-size: 0.75rem;
		padding: 0.25rem 0.45rem;
	}

	.rulesbar-actions {
		display: flex;
		gap: 0.5rem;
	}

	.ghost {
		border-radius: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: transparent;
		color: rgba(226, 232, 240, 0.9);
		font-size: 0.72rem;
		padding: 0.45rem 0.7rem;
	}
</style>
