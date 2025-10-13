<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { BracketPreview } from '$lib/components/bracket/types';

	const dispatch = createEventDispatcher<{
		exportStructure: void;
	}>();

	export let preview: BracketPreview;
	export let formatName: string;
	export let teamCount: number;
	export let defaultSeriesLabel: string;

	const triggerExport = () => {
		dispatch('exportStructure');
	};
</script>

<div class="bracket-preview">
	<header class="bracket-preview__header">
		<div>
			<h2 class="text-xl font-semibold text-slate-100">{formatName} Preview</h2>
			<p class="text-xs text-slate-400">
				Configured for {teamCount} teams - Default series {defaultSeriesLabel}
			</p>
		</div>
		<button type="button" class="export-button" on:click={triggerExport}>Export structure</button>
	</header>

	<div class="mt-6 space-y-6">
		{#if preview.type === 'single'}
			<div class="bracket-scroll">
				<div class="bracket-lane">
					{#each preview.rounds as round}
						<div class="bracket-card">
							<div class="bracket-card__header">
								<span class="bracket-card__tag">Single Elim</span>
								<h3 class="bracket-card__title">{round.title}</h3>
							</div>
							<div class="bracket-card__matches">
								{#each round.matches as match}
									<div class="match-tile">
										<div class="team-slot">Team A</div>
										<div class="match-divider">vs</div>
										<div class="team-slot">Team B</div>
										<span class="series-tag">{match.bestOf}</span>
									</div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>
		{:else if preview.type === 'double'}
			<div class="space-y-8">
				<section>
					<h3 class="section-eyebrow section-eyebrow--upper">Upper Bracket</h3>
					<div class="bracket-scroll">
						<div class="bracket-lane">
							{#each preview.data.winners as round}
								<div class="bracket-card">
									<div class="bracket-card__header">
										<span class="bracket-card__tag">Upper</span>
										<h4 class="bracket-card__title">{round.title}</h4>
									</div>
									<div class="bracket-card__matches">
										{#each round.matches as match}
											<div class="match-tile">
												<div class="team-slot">Seed A</div>
												<div class="match-divider">vs</div>
												<div class="team-slot">Seed B</div>
												<span class="series-tag">{match.bestOf}</span>
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>
				</section>

				<section>
					<h3 class="section-eyebrow section-eyebrow--lower">Lower Bracket</h3>
					<div class="bracket-scroll">
						<div class="bracket-lane">
							{#each preview.data.losers as round}
								<div class="bracket-card bracket-card--alt">
									<div class="bracket-card__header">
										<span class="bracket-card__tag">Lower</span>
										<h4 class="bracket-card__title">{round.title}</h4>
									</div>
									<div class="bracket-card__matches">
										{#each round.matches as match}
											<div class="match-tile">
												<div class="team-slot">Loser A</div>
												<div class="match-divider">vs</div>
												<div class="team-slot">Loser B</div>
												<span class="series-tag">{match.bestOf}</span>
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>
				</section>

				<section>
					<h3 class="section-eyebrow section-eyebrow--finals">Finals</h3>
					<div class="bracket-scroll">
						<div class="bracket-lane">
							{#each preview.data.finals as round}
								<div class="bracket-card bracket-card--highlight">
									<div class="bracket-card__header">
										<span class="bracket-card__tag">Finals</span>
										<h4 class="bracket-card__title">{round.title}</h4>
									</div>
									<div class="bracket-card__matches">
										{#each round.matches as match}
											<div class="match-tile">
												<div class="team-slot">Winner Bracket</div>
												<div class="match-divider">vs</div>
												<div class="team-slot">Lower Champ</div>
												<span class="series-tag">{match.bestOf}</span>
											</div>
										{/each}
									</div>
								</div>
							{/each}
						</div>
					</div>
				</section>
			</div>
		{:else}
			<div class="bracket-scroll">
				<div class="bracket-lane">
					{#each preview.rounds as stage}
						<div class="bracket-card bracket-card--swiss">
							<h3 class="bracket-card__title">{stage.record}</h3>
							<p class="text-xs text-slate-400">{stage.bestOf}</p>
							<span class="swiss-counter">{stage.matches} matches</span>
						</div>
					{/each}
				</div>
	</div>
	{/if}
</div>

<style>
	.bracket-preview {
		border-radius: 1.75rem;
		padding: 1.75rem;
		background: rgba(8, 14, 24, 0.92);
		border: 1px solid rgba(56, 189, 248, 0.1);
		box-shadow: 0 40px 80px rgba(8, 14, 24, 0.55);
	}

	.bracket-preview__header {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		justify-content: space-between;
		align-items: flex-start;
	}

	@media (min-width: 768px) {
		.bracket-preview__header {
			flex-direction: row;
			align-items: center;
		}
	}

	.section-eyebrow {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.3em;
		margin-bottom: 0.6rem;
		color: rgba(148, 163, 184, 0.7);
	}

	.section-eyebrow--upper {
		color: rgba(56, 189, 248, 0.75);
	}

	.section-eyebrow--lower {
		color: rgba(236, 72, 153, 0.75);
	}

	.section-eyebrow--finals {
		color: rgba(249, 168, 38, 0.85);
	}

	.bracket-scroll {
		position: relative;
		overflow-x: auto;
		padding: 0 1rem 1.25rem 1rem;
		margin: -0.5rem -1rem 0;
	}

	.bracket-lane {
		display: flex;
		align-items: flex-start;
		gap: 1.75rem;
		padding: 0.75rem 0;
		min-width: max(100%, calc(320px * 3));
	}

	.bracket-card {
		position: relative;
		border-radius: 1.25rem;
		padding: 1.4rem;
		background: radial-gradient(circle at top, rgba(56, 189, 248, 0.08) 0, rgba(15, 23, 42, 0.85) 55%);
		border: 1px solid rgba(56, 189, 248, 0.25);
		box-shadow: 0 28px 50px rgba(8, 20, 35, 0.55);
		min-width: 320px;
		flex-shrink: 0;
	}

	.bracket-card--alt {
		border-color: rgba(236, 72, 153, 0.25);
		background: radial-gradient(circle at top, rgba(236, 72, 153, 0.1) 0, rgba(15, 23, 42, 0.85) 55%);
	}

	.bracket-card--highlight {
		border-color: rgba(251, 191, 36, 0.4);
		background: radial-gradient(circle at top, rgba(251, 191, 36, 0.12) 0, rgba(15, 23, 42, 0.88) 60%);
	}

	.bracket-card--swiss {
		border: 1px solid rgba(14, 165, 233, 0.35);
		background: linear-gradient(135deg, rgba(8, 20, 35, 0.9), rgba(12, 24, 44, 0.9));
		box-shadow: inset 0 0 40px rgba(14, 165, 233, 0.15), 0 20px 40px rgba(8, 20, 35, 0.45);
		padding: 1.5rem;
	}

	.bracket-card__header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 0.5rem;
	}

	.bracket-card__tag {
		font-size: 0.65rem;
		text-transform: uppercase;
		letter-spacing: 0.2em;
		color: rgba(56, 189, 248, 0.7);
	}

	.bracket-card__title {
		font-size: 1rem;
		font-weight: 600;
		color: rgb(226, 232, 240);
	}

	.bracket-card__matches {
		display: grid;
		gap: 0.9rem;
		margin-top: 1rem;
	}

	.match-tile {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: center;
		gap: 0.75rem;
		padding: 0.85rem 1rem;
		border-radius: 0.9rem;
		background: linear-gradient(120deg, rgba(15, 23, 42, 0.6), rgba(8, 20, 35, 0.9));
		border: 1px solid rgba(148, 163, 184, 0.14);
		box-shadow: 0 12px 24px rgba(8, 20, 35, 0.45);
	}

	.match-tile::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		border: 1px solid transparent;
		background: linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(236, 72, 153, 0.2)) border-box;
		-webkit-mask:
			linear-gradient(#fff 0 0) padding-box,
			linear-gradient(#fff 0 0);
		mask:
			linear-gradient(#fff 0 0) padding-box,
			linear-gradient(#fff 0 0);
		-webkit-mask-composite: xor;
		mask-composite: exclude;
		opacity: 0;
		transition: opacity 0.2s ease;
	}

	.match-tile:hover::after {
		opacity: 1;
	}

	.team-slot {
		min-width: 110px;
		padding: 0.45rem 0.75rem;
		border-radius: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.7);
		color: rgb(226, 232, 240);
		font-size: 0.78rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	.match-divider {
		background: linear-gradient(90deg, rgba(56, 189, 248, 0.35), rgba(236, 72, 153, 0.35));
		color: white;
		font-size: 0.7rem;
		font-weight: 700;
		text-transform: uppercase;
		padding: 0.3rem 0.9rem;
		border-radius: 9999px;
		letter-spacing: 0.18em;
	}

	.series-tag {
		grid-column: span 3;
		justify-self: flex-end;
		font-size: 0.68rem;
		color: rgba(148, 163, 184, 0.7);
		letter-spacing: 0.15em;
		text-transform: uppercase;
	}

	.swiss-counter {
		font-size: 0.72rem;
		color: rgba(226, 232, 240, 0.75);
		letter-spacing: 0.08em;
		text-transform: uppercase;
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

	@media (max-width: 768px) {
		.match-tile {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-template-rows: auto auto;
			gap: 0.5rem;
		}

		.match-divider,
		.series-tag {
			grid-column: span 2;
			justify-self: center;
		}
	}
</style>
</div>
