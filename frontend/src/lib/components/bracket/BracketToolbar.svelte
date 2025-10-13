<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type {
		FormatConfig,
		FormatId,
		PresetConfig,
		SeriesId,
		SeriesOption
	} from '$lib/components/bracket/types';

	const dispatch = createEventDispatcher<{
		preset: string;
		export: void;
	}>();

	export let formats: FormatConfig[] = [];
	export let currentFormat: FormatConfig;
	export let availableSeries: SeriesOption[] = [];
	export let presets: PresetConfig[] = [];

	export let selectedFormatId: FormatId;
	export let selectedSeriesId: SeriesId;
	export let teamCount: number;

	const handlePresetChange = (event: Event) => {
		const select = event.currentTarget as HTMLSelectElement;
		dispatch('preset', select.value);
	};

	const triggerExport = () => {
		dispatch('export');
	};
</script>

<header class="builder-toolbar">
	<div class="toolbar-row">
		<!-- Format segmented -->
		<div class="segmented" role="tablist" aria-label="Format">
			{#each formats as format}
				<button
					type="button"
					role="tab"
					aria-selected={selectedFormatId === format.id}
					class={`seg-btn ${selectedFormatId === format.id ? 'is-active' : ''}`}
					title={`${format.description} Min ${format.minTeams}, Max ${format.maxTeams}.`}
					on:click={() => (selectedFormatId = format.id)}
				>
					{format.name}
				</button>
			{/each}
		</div>

		<!-- Default series -->
		<div class="series-group">
			<span class="toolbar-label">Series</span>
			<div class="series-pill-row">
				{#each availableSeries as option}
					<button
						type="button"
						class={`series-pill ${selectedSeriesId === option.id ? 'series-pill--active' : ''}`}
						on:click={() => (selectedSeriesId = option.id)}
					>
						{option.label}
					</button>
				{/each}
			</div>
		</div>

		<!-- Teams slider + number -->
		<div class="teams-group">
			<span class="toolbar-label">Teams</span>
			<div class="teams-inputs">
				<input
					type="range"
					min={currentFormat.minTeams}
					max={currentFormat.maxTeams}
					step="2"
					bind:value={teamCount}
				/>
				<input
					class="teams-number"
					type="number"
					min={currentFormat.minTeams}
					max={currentFormat.maxTeams}
					step="2"
					bind:value={teamCount}
				/>
			</div>
			<div class="team-ticks">
				<span>{currentFormat.minTeams}</span>
				<span>{teamCount}</span>
				<span>{currentFormat.maxTeams}</span>
			</div>
		</div>

		<!-- Presets + Export -->
		<div class="actions">
			<select class="preset-select" on:change={handlePresetChange}>
				<option selected disabled>Presets</option>
				{#each presets as preset}
					<option value={preset.id}>{preset.label}</option>
				{/each}
			</select>
			<button type="button" class="export-button" on:click={triggerExport}>Export</button>
		</div>
	</div>

	<p class="format-desc">
		{currentFormat.name}: {currentFormat.description}
		<span class="muted">({currentFormat.example})</span>
	</p>
</header>

<style>
	.builder-toolbar {
		position: sticky;
		top: 0;
		z-index: 20;
		background: rgba(12, 20, 33, 0.9);
		border: 1px solid rgba(148, 163, 184, 0.18);
		border-radius: 1.25rem;
		padding: 1rem 1.25rem;
		box-shadow: 0 24px 60px rgba(8, 17, 31, 0.45);
		backdrop-filter: blur(8px);
	}

	.toolbar-row {
		display: grid;
		grid-template-columns: 1.3fr 1.1fr 1fr auto;
		gap: 0.75rem;
		align-items: center;
	}

	@media (max-width: 1024px) {
		.toolbar-row {
			grid-template-columns: 1fr;
			gap: 0.6rem;
		}
	}

	.toolbar-label {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.18em;
		color: rgba(148, 163, 184, 0.75);
	}

	.segmented {
		display: inline-flex;
		gap: 6px;
		padding: 4px;
		border-radius: 9999px;
		background: rgba(15, 23, 42, 0.6);
		border: 1px solid rgba(148, 163, 184, 0.2);
	}

	.seg-btn {
		padding: 0.45rem 0.8rem;
		border-radius: 9999px;
		font-size: 0.78rem;
		color: rgba(226, 232, 240, 0.85);
		border: 1px solid transparent;
	}

	.seg-btn.is-active {
		background: rgba(56, 189, 248, 0.14);
		border-color: rgba(56, 189, 248, 0.45);
		color: #e2e8f0;
		box-shadow: 0 0 18px rgba(56, 189, 248, 0.25) inset;
	}

	.series-group {
		display: grid;
		gap: 0.35rem;
	}

	.series-pill-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.series-pill {
		border-radius: 9999px;
		padding: 0.45rem 1rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.6);
		color: rgba(226, 232, 240, 0.85);
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.18em;
	}

	.series-pill--active {
		border-color: rgba(236, 72, 153, 0.6);
		box-shadow: 0 0 18px rgba(236, 72, 153, 0.25);
		background: rgba(236, 72, 153, 0.12);
		color: rgb(255, 241, 246);
	}

	.teams-group {
		display: grid;
		gap: 0.35rem;
	}

	.teams-inputs {
		display: grid;
		grid-template-columns: 1fr 72px;
		gap: 0.5rem;
		align-items: center;
	}

	.teams-inputs input[type='range'] {
		width: 100%;
		accent-color: rgb(236, 72, 153);
	}

	.teams-number {
		width: 72px;
		padding: 0.45rem 0.5rem;
		border-radius: 0.6rem;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(15, 23, 42, 0.65);
		color: #e2e8f0;
		font-size: 0.8rem;
		text-align: center;
	}

	.team-ticks {
		display: flex;
		justify-content: space-between;
		font-size: 0.68rem;
		color: rgba(148, 163, 184, 0.7);
	}

	.actions {
		display: inline-flex;
		gap: 0.5rem;
		justify-self: end;
	}

	.preset-select {
		border-radius: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.65);
		color: rgba(226, 232, 240, 0.9);
		font-size: 0.78rem;
		padding: 0.45rem 0.6rem;
	}

	.export-button {
		border-radius: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.65);
		color: rgba(226, 232, 240, 0.9);
		padding: 0.5rem 0.9rem;
		font-size: 0.72rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
	}

	.format-desc {
		margin-top: 0.5rem;
		font-size: 0.72rem;
		color: rgba(148, 163, 184, 0.8);
	}

	.muted {
		color: rgba(148, 163, 184, 0.6);
	}
</style>
