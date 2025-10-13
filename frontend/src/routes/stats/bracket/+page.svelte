<script lang="ts">
	type FormatId = 'single' | 'double' | 'swiss';
	type SeriesId = 'bo1' | 'bo3' | 'bo5';
	type SeriesOption = { id: SeriesId; label: string; games: number };

	type FormatConfig = {
		id: FormatId;
		name: string;
		description: string;
		bestOfOptions: SeriesId[];
		minTeams: number;
		maxTeams: number;
		example: string;
	};

	const formats: FormatConfig[] = [
		{
			id: 'single',
			name: 'Single Elimination',
			description: 'Classic playoffs ladder. Teams exit after a single loss.',
			bestOfOptions: ['bo1', 'bo3', 'bo5'],
			minTeams: 4,
			maxTeams: 16,
			example: 'LCS Summer playoffs close with a single-elim finals weekend.'
		},
		{
			id: 'double',
			name: 'Double Elimination',
			description: 'Upper and lower brackets with a potential bracket reset in the grand final.',
			bestOfOptions: ['bo3', 'bo5'],
			minTeams: 4,
			maxTeams: 16,
			example: 'MSI playoff bracket pairs uppers, lowers, and best-of-five finals.'
		},
		{
			id: 'swiss',
			name: 'Swiss Stage',
			description: 'Teams face opponents with similar records; advance or exit after a set win/loss total.',
			bestOfOptions: ['bo1', 'bo3'],
			minTeams: 8,
			maxTeams: 16,
			example: 'Worlds Swiss stage mixes Bo1 openers with Bo3 advancement/elimination matches.'
		}
	];

	const seriesOptions: SeriesOption[] = [
		{ id: 'bo1', label: 'Best-of-1', games: 1 },
		{ id: 'bo3', label: 'Best-of-3', games: 3 },
		{ id: 'bo5', label: 'Best-of-5', games: 5 }
	];

	const seriesLookup = new Map(seriesOptions.map((option) => [option.id, option] as const));

	let selectedFormatId: FormatId = 'single';
	let selectedSeriesId: SeriesId = 'bo3';
	let teamCount = 8;
	let roundSeriesOverrides: Record<string, SeriesId> = {};

	let currentFormat: FormatConfig = formats[0];
	let availableSeries: SeriesOption[] = seriesOptions;
	let previousFormatId: FormatId = selectedFormatId;

	const getSeriesOption = (id: SeriesId): SeriesOption => seriesLookup.get(id) ?? seriesOptions[0];

	const ensureAllowed = (id: SeriesId, fallback: SeriesId): SeriesOption => {
		const allowedIds = new Set(currentFormat.bestOfOptions);
		const candidate = seriesLookup.get(id);
		if (candidate && allowedIds.has(candidate.id)) {
			return candidate;
		}
		const fallbackOption = seriesLookup.get(fallback);
		if (fallbackOption && allowedIds.has(fallbackOption.id)) {
			return fallbackOption;
		}
		return seriesLookup.get(currentFormat.bestOfOptions[0]) ?? seriesOptions[0];
	};

	const resolveSeriesOption = (key: string, fallback: SeriesId) => ensureAllowed(roundSeriesOverrides[key] ?? fallback, fallback);

	const updateSeriesOverride = (key: string, id: SeriesId) => {
		roundSeriesOverrides = { ...roundSeriesOverrides, [key]: id };
	};

	const currentOverride = (key: string, fallback: SeriesId) => roundSeriesOverrides[key] ?? fallback;

	$: currentFormat = formats.find((format) => format.id === selectedFormatId) ?? formats[0];
	$: availableSeries = seriesOptions.filter((option) => currentFormat.bestOfOptions.includes(option.id));

	$: {
		if (!availableSeries.some((option) => option.id === selectedSeriesId)) {
			selectedSeriesId = availableSeries[0]?.id ?? 'bo1';
		}
	}

	$: {
		const { minTeams, maxTeams } = currentFormat;
		if (teamCount < minTeams) teamCount = minTeams;
		if (teamCount > maxTeams) teamCount = maxTeams;
	}

	$: {
		if (previousFormatId !== selectedFormatId) {
			previousFormatId = selectedFormatId;
			roundSeriesOverrides = {};
		}
	}

	type RoundMatch = { label: string; key: string; seriesId: SeriesId; bestOf: string };
	type SingleRound = { title: string; key: string; defaultSeriesId: SeriesId; matches: RoundMatch[] };
	type DoubleBracket = { winners: SingleRound[]; losers: SingleRound[]; finals: SingleRound[] };
	type SwissRound = { record: string; key: string; defaultSeriesId: SeriesId; bestOf: string; matches: number };
	type BracketPreview =
		| { type: 'single'; rounds: SingleRound[] }
		| { type: 'double'; data: DoubleBracket }
		| { type: 'swiss'; rounds: SwissRound[] };

	const buildSingleElimination = (): BracketPreview => {
		const rounds: SingleRound[] = [];
		const defaultSeries = ensureAllowed(selectedSeriesId, selectedSeriesId);
		const totalRounds = Math.ceil(Math.log2(teamCount));
		let matchesInRound = Math.pow(2, Math.max(totalRounds - 1, 0));

		for (let round = 1; round <= totalRounds; round += 1) {
			const key = `single_round_${round}`;
			const option = resolveSeriesOption(key, defaultSeries.id);
			const matches: RoundMatch[] = Array.from({ length: matchesInRound }, (_, index) => ({
				label: `Match ${String.fromCharCode(65 + index)}`,
				key,
				seriesId: option.id,
				bestOf: option.label
			}));

			rounds.push({
				title: round === totalRounds ? 'Final' : `Round ${round}`,
				key,
				defaultSeriesId: defaultSeries.id,
				matches
			});

			matchesInRound = Math.max(1, Math.floor(matchesInRound / 2));
		}

		return { type: 'single', rounds };
	};

	const buildDoubleElimination = (): BracketPreview => {
		const defaultSeries = ensureAllowed(selectedSeriesId, selectedSeriesId);
		const winners: SingleRound[] = [];
		const losers: SingleRound[] = [];

		const upperRounds = Math.ceil(Math.log2(teamCount));
		let upperMatches = Math.pow(2, Math.max(upperRounds - 1, 0));
		for (let i = 1; i <= upperRounds; i += 1) {
			const key = `double_upper_${i}`;
			const option = resolveSeriesOption(key, defaultSeries.id);
			const matches: RoundMatch[] = Array.from({ length: upperMatches }, (_, index) => ({
				label: `Upper ${i}-${index + 1}`,
				key,
				seriesId: option.id,
				bestOf: option.label
			}));

			winners.push({
				title: i === upperRounds ? 'Upper Final' : `Upper Round ${i}`,
				key,
				defaultSeriesId: defaultSeries.id,
				matches
			});

			upperMatches = Math.max(1, Math.floor(upperMatches / 2));
		}

		const lowerRounds = upperRounds + Math.max(0, upperRounds - 1);
		let lowerMatches = Math.pow(2, Math.max(upperRounds - 2, 0));
		for (let i = 1; i <= lowerRounds; i += 1) {
			const key = `double_lower_${i}`;
			const fallback: SeriesId = i > lowerRounds - 2 ? 'bo5' : defaultSeries.id;
			const option = resolveSeriesOption(key, fallback);
			const matches: RoundMatch[] = Array.from({ length: Math.max(1, lowerMatches) }, (_, index) => ({
				label: `Lower ${i}-${index + 1}`,
				key,
				seriesId: option.id,
				bestOf: option.label
			}));

			const title = i === lowerRounds ? 'Lower Final' : `Lower Round ${i}${i === lowerRounds - 1 ? ' (Qualifier)' : ''}`;
			losers.push({
				title,
				key,
				defaultSeriesId: fallback,
				matches
			});

			if (i % 2 === 0) {
				lowerMatches = Math.max(1, Math.floor(lowerMatches / 2));
			}
		}

		const finalKey = 'double_finals_grand';
		const finalOption = resolveSeriesOption(finalKey, 'bo5');
		const finals: SingleRound[] = [
			{
				title: 'Grand Final',
				key: finalKey,
				defaultSeriesId: 'bo5',
				matches: [
					{
						label: 'Championship Series',
						key: finalKey,
						seriesId: finalOption.id,
						bestOf: finalOption.label
					}
				]
			}
		];

		return { type: 'double', data: { winners, losers, finals } };
	};

	const buildSwiss = (): BracketPreview => {
		const template: Array<{ record: string; defaultId: SeriesId; matches: number }> = [
			{ record: '0 - 0 (Openers)', defaultId: 'bo1', matches: 4 },
			{ record: '1 - 0 / 0 - 1', defaultId: 'bo1', matches: 4 },
			{ record: '2 - 0 / 1 - 1 / 0 - 2', defaultId: 'bo3', matches: 6 },
			{ record: '2 - 1 Advancement', defaultId: 'bo3', matches: 3 },
			{ record: '2 - 2 Elimination', defaultId: 'bo3', matches: 3 }
		];

		const rounds: SwissRound[] = template.map((stage, index) => {
			const key = `swiss_stage_${index + 1}`;
			const option = resolveSeriesOption(key, stage.defaultId);
			return {
				record: stage.record,
				key,
				defaultSeriesId: stage.defaultId,
				bestOf: option.label,
				matches: stage.matches
			};
		});

		return { type: 'swiss', rounds };
	};

	const buildPreview = (): BracketPreview => {
		switch (selectedFormatId) {
			case 'single':
				return buildSingleElimination();
			case 'double':
				return buildDoubleElimination();
			case 'swiss':
			default:
				return buildSwiss();
		}
	};

	let bracketPreview: BracketPreview = buildPreview();
	$: bracketPreview = buildPreview();
</script>

<section class="bracket-page">
	<div class="controls-strip">
		<div class="controls-column">
			<span class="controls-label">Format</span>
			<div class="format-select">
				<select bind:value={selectedFormatId}>
					{#each formats as format}
						<option value={format.id}>{format.name}</option>
					{/each}
				</select>
				<p class="format-description">{currentFormat.description}</p>
			</div>
		</div>

		<div class="controls-column">
			<span class="controls-label">Default series</span>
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
			<p class="controls-hint">Override rounds individually below if needed.</p>
		</div>

		<div class="controls-column">
			<span class="controls-label">Team count</span>
			<div class="team-slider">
				<input type="range" min={currentFormat.minTeams} max={currentFormat.maxTeams} step="2" bind:value={teamCount} />
				<div class="team-slider__ticks">
					<span>{currentFormat.minTeams}</span>
					<span>{teamCount}</span>
					<span>{currentFormat.maxTeams}</span>
				</div>
				<p class="controls-hint">{currentFormat.example}</p>
			</div>
		</div>
	</div>

	{#if bracketPreview.type === 'single'}
		<details class="round-settings" open>
			<summary>Round series overrides</summary>
			<div class="round-config-grid">
				{#each bracketPreview.rounds as round}
					<label class="round-config">
						<span class="round-config__label">{round.title}</span>
						<select
							class="round-select"
							value={currentOverride(round.key, round.defaultSeriesId)}
							on:change={(event) => updateSeriesOverride(round.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as option}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
		</details>
	{:else if bracketPreview.type === 'double'}
		<details class="round-settings" open>
			<summary>Upper bracket overrides</summary>
			<div class="round-config-grid">
				{#each bracketPreview.data.winners as round}
					<label class="round-config">
						<span class="round-config__label">{round.title}</span>
						<select
							class="round-select"
							value={currentOverride(round.key, round.defaultSeriesId)}
							on:change={(event) => updateSeriesOverride(round.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as option}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
		</details>
		<details class="round-settings" open>
			<summary>Lower bracket overrides</summary>
			<div class="round-config-grid">
				{#each bracketPreview.data.losers as round}
					<label class="round-config">
						<span class="round-config__label">{round.title}</span>
						<select
							class="round-select"
							value={currentOverride(round.key, round.defaultSeriesId)}
							on:change={(event) => updateSeriesOverride(round.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as option}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
		</details>
		<details class="round-settings" open>
			<summary>Finals overrides</summary>
			<div class="round-config-grid">
				{#each bracketPreview.data.finals as round}
					<label class="round-config">
						<span class="round-config__label">{round.title}</span>
						<select
							class="round-select"
							value={currentOverride(round.key, round.defaultSeriesId)}
							on:change={(event) => updateSeriesOverride(round.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as option}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
		</details>
	{:else}
		<details class="round-settings" open>
			<summary>Swiss round overrides</summary>
			<div class="round-config-grid">
				{#each bracketPreview.rounds as stage}
					<label class="round-config">
						<span class="round-config__label">{stage.record}</span>
						<select
							class="round-select"
							value={currentOverride(stage.key, stage.defaultSeriesId)}
							on:change={(event) => updateSeriesOverride(stage.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as option}
								<option value={option.id}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/each}
			</div>
		</details>
	{/if}

	<div class="bracket-preview">
		<header class="bracket-preview__header">
			<div>
				<h2 class="text-xl font-semibold text-slate-100">{currentFormat.name} Preview</h2>
				<p class="text-xs text-slate-400">Configured for {teamCount} teams - Default series {getSeriesOption(selectedSeriesId).label}</p>
			</div>
			<button type="button" class="export-button">Export structure</button>
		</header>

		<div class="mt-6 space-y-6">
			{#if bracketPreview.type === 'single'}
				<div class="bracket-scroll">
					<div class="bracket-lane">
						{#each bracketPreview.rounds as round}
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
			{:else if bracketPreview.type === 'double'}
				<div class="space-y-8">
					<section>
						<h3 class="section-eyebrow section-eyebrow--upper">Upper Bracket</h3>
						<div class="bracket-scroll">
							<div class="bracket-lane">
								{#each bracketPreview.data.winners as round}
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
								{#each bracketPreview.data.losers as round}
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
								{#each bracketPreview.data.finals as round}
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
						{#each bracketPreview.rounds as stage}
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
	</div>

	<div class="guide-card">
		<h3>Next steps</h3>
		<ul>
			<li>Export the structure to JSON and feed it into your broadcast graphics or bracket renderer.</li>
			<li>Map team seeds from the draft board and render match cards dynamically.</li>
			<li>For Swiss stages, pair teams via Buchholz or first-available opponent logic.</li>
		</ul>
	</div>
</section>

<style>
	.bracket-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.controls-strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 1.25rem;
		padding: 1.5rem;
		border-radius: 1.5rem;
		background: rgba(12, 20, 33, 0.9);
		border: 1px solid rgba(148, 163, 184, 0.18);
		box-shadow: 0 24px 60px rgba(8, 17, 31, 0.55);
	}

	.controls-column {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.controls-label {
		font-size: 0.72rem;
		text-transform: uppercase;
		letter-spacing: 0.22em;
		color: rgba(148, 163, 184, 0.75);
	}

	.controls-hint {
		font-size: 0.7rem;
		color: rgba(148, 163, 184, 0.65);
	}

	.format-select select {
		width: 100%;
		border-radius: 0.9rem;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(15, 23, 42, 0.7);
		color: rgb(226, 232, 240);
		padding: 0.55rem 0.8rem;
		font-size: 0.82rem;
	}

	.format-description {
		margin-top: 0.45rem;
		font-size: 0.7rem;
		color: rgba(148, 163, 184, 0.7);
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

	.team-slider {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.team-slider input {
		width: 100%;
		accent-color: rgb(236, 72, 153);
	}

	.team-slider__ticks {
		display: flex;
		justify-content: space-between;
		font-size: 0.68rem;
		color: rgba(148, 163, 184, 0.7);
	}

	.round-settings {
		border-radius: 1.25rem;
		border: 1px solid rgba(56, 189, 248, 0.18);
		background: rgba(10, 18, 30, 0.88);
		box-shadow: 0 18px 40px rgba(8, 17, 31, 0.45);
		padding: 1.1rem 1.5rem 1.4rem;
	}

	.round-settings summary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.78rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.22em;
		color: rgba(191, 219, 254, 0.85);
		cursor: pointer;
		margin-bottom: 0.9rem;
	}

	.round-settings summary::-webkit-details-marker {
		display: none;
	}

	.round-settings summary::after {
		content: '+';
		margin-left: auto;
		font-size: 1rem;
		color: rgba(191, 219, 254, 0.5);
	}

	.round-settings[open] summary::after {
		content: '-';
	}

	.round-config-grid {
		display: grid;
		gap: 0.75rem;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
	}

	.round-config {
		display: grid;
		gap: 0.35rem;
	}

	.round-config__label {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.12em;
		color: rgba(148, 163, 184, 0.75);
	}

	.round-select {
		border-radius: 0.8rem;
		border: 1px solid rgba(148, 163, 184, 0.25);
		background: rgba(15, 23, 42, 0.65);
		color: rgb(226, 232, 240);
		padding: 0.5rem 0.75rem;
		font-size: 0.75rem;
	}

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
		-webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
		mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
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
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.35rem 0.9rem;
		border-radius: 9999px;
		background: rgba(14, 165, 233, 0.15);
		border: 1px solid rgba(14, 165, 233, 0.3);
		color: rgba(191, 219, 254, 0.9);
		font-size: 0.7rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}

	.guide-card {
		border-radius: 1.25rem;
		border: 1px solid rgba(148, 163, 184, 0.18);
		background: rgba(12, 20, 33, 0.9);
		box-shadow: 0 24px 60px rgba(8, 17, 31, 0.5);
		padding: 1.5rem;
		font-size: 0.78rem;
		color: rgba(148, 163, 184, 0.8);
	}

	.guide-card h3 {
		margin-bottom: 0.7rem;
		font-size: 0.9rem;
		font-weight: 600;
		color: rgb(226, 232, 240);
	}

	.guide-card ul {
		list-style: disc;
		margin-left: 1.25rem;
		line-height: 1.4;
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
