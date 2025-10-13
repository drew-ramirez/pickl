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

	/* ===========================
	   New: presets + rules chips
	   =========================== */

	const presets = [
		{ id: 'lcs_bo5_final', label: 'LCS (Bo5 Final)', fmt: 'single', series: 'bo3' },
		{ id: 'msi_double', label: 'MSI (Double Elim)', fmt: 'double', series: 'bo5' },
		{ id: 'worlds_swiss', label: 'Worlds (Swiss)', fmt: 'swiss', series: 'bo1' }
	] as const;

	function applyPreset(id: string) {
		const p = presets.find((x) => x.id === id);
		if (!p) return;
		selectedFormatId = p.fmt as FormatId;
		selectedSeriesId = p.series as SeriesId;
		roundSeriesOverrides = {};
		// Special-case: make the last single-elim round Bo5 for LCS preset
		if (p.id === 'lcs_bo5_final') {
			const preview = buildPreview();
			if (preview.type === 'single') {
				const last = preview.rounds[preview.rounds.length - 1];
				if (last) updateSeriesOverride(last.key, 'bo5');
			}
		}
	}

	type RoundChip = { key: string; title: string; current: SeriesId; fallback: SeriesId };

	function currentRoundChips(): RoundChip[] {
		if (bracketPreview.type === 'single') {
			return bracketPreview.rounds.map((r) => ({
				key: r.key,
				title: r.title,
				current: currentOverride(r.key, r.defaultSeriesId),
				fallback: r.defaultSeriesId
			}));
		}
		if (bracketPreview.type === 'double') {
			return [
				...bracketPreview.data.winners.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId
				})),
				...bracketPreview.data.losers.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId
				})),
				...bracketPreview.data.finals.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId
				}))
			];
		}
		// swiss
		return bracketPreview.rounds.map((s) => ({
			key: s.key,
			title: s.record,
			current: currentOverride(s.key, s.defaultSeriesId),
			fallback: s.defaultSeriesId
		}));
	}

	function applyToAll(id: SeriesId) {
		const chips = currentRoundChips();
		const next: Record<string, SeriesId> = {};
		for (const c of chips) next[c.key] = id;
		roundSeriesOverrides = next;
	}

	function resetOverrides() {
		roundSeriesOverrides = {};
	}
</script>

<section class="bracket-page">
	<!-- Sticky compact toolbar -->
	<header class="builder-toolbar">
		<div class="toolbar-row">
			<!-- Format segmented -->
			<div class="segmented" role="tablist" aria-label="Format">
				{#each formats as f}
					<button
						type="button"
						role="tab"
						aria-selected={selectedFormatId === f.id}
						class={`seg-btn ${selectedFormatId === f.id ? 'is-active' : ''}`}
						title={`${f.description} Min ${f.minTeams}, Max ${f.maxTeams}.`}
						on:click={() => (selectedFormatId = f.id)}
					>
						{f.name}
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
					<input type="range" min={currentFormat.minTeams} max={currentFormat.maxTeams} step="2" bind:value={teamCount} />
					<input class="teams-number" type="number" min={currentFormat.minTeams} max={currentFormat.maxTeams} step="2" bind:value={teamCount} />
				</div>
				<div class="team-ticks">
					<span>{currentFormat.minTeams}</span>
					<span>{teamCount}</span>
					<span>{currentFormat.maxTeams}</span>
				</div>
			</div>

			<!-- Presets + Export -->
			<div class="actions">
				<select class="preset-select" on:change={(e) => applyPreset((e.target as HTMLSelectElement).value)}>
					<option selected disabled>Presets</option>
					{#each presets as p}
						<option value={p.id}>{p.label}</option>
					{/each}
				</select>
				<button type="button" class="export-button">Export</button>
			</div>
		</div>

		<p class="format-desc">
			{currentFormat.name}: {currentFormat.description}
			<span class="muted">({currentFormat.example})</span>
		</p>
	</header>

	<!-- Rules bar with per-round override chips -->
	<div class="rulesbar">
		<div class="rulesbar-left">
			<span class="rulesbar-label">Round rules</span>
			<div class="chip-scroll">
				{#each currentRoundChips() as c}
					<div class="round-chip" title={`Default ${getSeriesOption(c.fallback).label}`}>
						<span class="chip-title">{c.title}</span>
						<select
							class="chip-select"
							value={currentOverride(c.key, c.fallback)}
							on:change={(event) => updateSeriesOverride(c.key, (event.currentTarget as HTMLSelectElement).value as SeriesId)}
						>
							{#each availableSeries as opt}
								<option value={opt.id}>{opt.label}</option>
							{/each}
						</select>
					</div>
				{/each}
			</div>
		</div>
		<div class="rulesbar-actions">
			<button type="button" class="ghost" on:click={() => applyToAll(selectedSeriesId)}>Apply default to all</button>
			<button type="button" class="ghost" on:click={resetOverrides}>Reset overrides</button>
		</div>
	</div>

	<!-- Preview -->
	<div class="bracket-preview">
		<header class="bracket-preview__header">
			<div>
				<h2 class="text-xl font-semibold text-slate-100">{currentFormat.name} Preview</h2>
				<p class="text-xs text-slate-400">Configured for {teamCount} teams — Default series {getSeriesOption(selectedSeriesId).label}</p>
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
	/* Layout */
	.bracket-page { display: flex; flex-direction: column; gap: 1.5rem; }

	/* ===== Sticky compact toolbar ===== */
	.builder-toolbar {
		position: sticky; top: 0; z-index: 20;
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
	@media (max-width: 1024px) { .toolbar-row { grid-template-columns: 1fr; gap: .6rem; } }

	.toolbar-label { font-size: .72rem; text-transform: uppercase; letter-spacing: .18em; color: rgba(148,163,184,.75); }
	.segmented { display: inline-flex; gap: 6px; padding: 4px; border-radius: 9999px; background: rgba(15,23,42,.6); border: 1px solid rgba(148,163,184,.2); }
	.seg-btn { padding: .45rem .8rem; border-radius: 9999px; font-size: .78rem; color: rgba(226,232,240,.85); border: 1px solid transparent; }
	.seg-btn.is-active { background: rgba(56,189,248,.14); border-color: rgba(56,189,248,.45); color: #e2e8f0; box-shadow: 0 0 18px rgba(56,189,248,.25) inset; }

	.series-group { display: grid; gap: .35rem; }
	.series-pill-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
	.series-pill {
		border-radius: 9999px; padding: 0.45rem 1rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		background: rgba(15, 23, 42, 0.6);
		color: rgba(226, 232, 240, 0.85);
		font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.18em;
	}
	.series-pill--active {
		border-color: rgba(236, 72, 153, 0.6);
		box-shadow: 0 0 18px rgba(236, 72, 153, 0.25);
		background: rgba(236, 72, 153, 0.12);
		color: rgb(255, 241, 246);
	}

	.teams-group { display: grid; gap: .35rem; }
	.teams-inputs { display: grid; grid-template-columns: 1fr 72px; gap: .5rem; align-items: center; }
	.teams-inputs input[type="range"] { width: 100%; accent-color: rgb(236, 72, 153); }
	.teams-number {
		width: 72px; padding: .45rem .5rem; border-radius: .6rem;
		border: 1px solid rgba(148,163,184,.25); background: rgba(15,23,42,.65);
		color: #e2e8f0; font-size: .8rem; text-align: center;
	}
	.team-ticks { display:flex; justify-content:space-between; font-size:.68rem; color: rgba(148,163,184,.7); }

	.actions { display: inline-flex; gap: .5rem; justify-self: end; }
	.preset-select { border-radius: .75rem; border: 1px solid rgba(148,163,184,.2); background: rgba(15,23,42,.65); color: rgba(226,232,240,.9); font-size: .78rem; padding: .45rem .6rem; }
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

	.format-desc { margin-top: .5rem; font-size: .72rem; color: rgba(148,163,184,.8); }
	.format-desc .muted { color: rgba(148,163,184,.6); }

	/* ===== Rules bar ===== */
	.rulesbar {
		display: grid; grid-template-columns: 1fr auto; gap: .75rem; align-items: center;
		padding: .9rem 1.25rem;
		border-radius: 1rem;
		background: rgba(10, 18, 30, 0.88);
		border: 1px solid rgba(56, 189, 248, 0.18);
	}
	.rulesbar-left { display:flex; gap:.75rem; align-items:center; min-width:0; }
	.rulesbar-label { font-size: .72rem; text-transform: uppercase; letter-spacing:.22em; color: rgba(191,219,254,.85); }
	.chip-scroll { display:flex; gap:.5rem; overflow:auto; padding-bottom:.2rem; }
	.round-chip { display:flex; align-items:center; gap:.45rem; padding:.35rem .5rem; border:1px solid rgba(148,163,184,.2); background: rgba(15,23,42,.6); border-radius:.75rem; }
	.chip-title { font-size:.75rem; color:#e2e8f0; white-space:nowrap; }
	.chip-select { border-radius:.5rem; border:1px solid rgba(148,163,184,.25); background: rgba(8,14,24,.8); color:#e2e8f0; font-size:.75rem; padding:.25rem .45rem; }
	.rulesbar-actions { display:flex; gap:.5rem; }
	.ghost { border-radius:.75rem; border:1px solid rgba(148,163,184,.2); background: transparent; color: rgba(226,232,240,.9); font-size:.72rem; padding:.45rem .7rem; }

	/* ===== Preview & cards (yours, kept) ===== */
	.bracket-preview {
		border-radius: 1.75rem;
		padding: 1.75rem;
		background: rgba(8, 14, 24, 0.92);
		border: 1px solid rgba(56, 189, 248, 0.1);
		box-shadow: 0 40px 80px rgba(8, 14, 24, 0.55);
	}
	.bracket-preview__header { display: flex; flex-direction: column; gap: 1rem; justify-content: space-between; align-items: flex-start; }
	@media (min-width: 768px) { .bracket-preview__header { flex-direction: row; align-items: center; } }

	.section-eyebrow { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.3em; margin-bottom: 0.6rem; color: rgba(148, 163, 184, 0.7); }
	.section-eyebrow--upper { color: rgba(56, 189, 248, 0.75); }
	.section-eyebrow--lower { color: rgba(236, 72, 153, 0.75); }
	.section-eyebrow--finals { color: rgba(249, 168, 38, 0.85); }

	.bracket-scroll { position: relative; overflow-x: auto; padding: 0 1rem 1.25rem 1rem; margin: -0.5rem -1rem 0; }
	.bracket-lane { display: flex; align-items: flex-start; gap: 1.75rem; padding: 0.75rem 0; min-width: max(100%, calc(320px * 3)); }

	.bracket-card {
		position: relative; border-radius: 1.25rem; padding: 1.4rem;
		background: radial-gradient(circle at top, rgba(56, 189, 248, 0.08) 0, rgba(15, 23, 42, 0.85) 55%);
		border: 1px solid rgba(56, 189, 248, 0.25);
		box-shadow: 0 28px 50px rgba(8, 20, 35, 0.55);
		min-width: 320px; flex-shrink: 0;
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
	.bracket-card__header { display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; }
	.bracket-card__tag { font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.2em; color: rgba(56, 189, 248, 0.7); }
	.bracket-card__title { font-size: 1rem; font-weight: 600; color: rgb(226, 232, 240); }
	.bracket-card__matches { display: grid; gap: 0.9rem; margin-top: 1rem; }

	.match-tile {
		position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: center; gap: 0.75rem; padding: 0.85rem 1rem;
		border-radius: 0.9rem; background: linear-gradient(120deg, rgba(15, 23, 42, 0.6), rgba(8, 20, 35, 0.9));
		border: 1px solid rgba(148, 163, 184, 0.14);
		box-shadow: 0 12px 24px rgba(8, 20, 35, 0.45);
	}
	.match-tile::after {
		content: ''; position: absolute; inset: 0; border-radius: inherit; border: 1px solid transparent;
		background: linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(236, 72, 153, 0.2)) border-box;
		-webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0); mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
		-webkit-mask-composite: xor; mask-composite: exclude; opacity: 0; transition: opacity 0.2s ease;
	}
	.match-tile:hover::after { opacity: 1; }

	.team-slot {
		min-width: 110px; padding: 0.45rem 0.75rem; border-radius: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2); background: rgba(15, 23, 42, 0.7);
		color: rgb(226, 232, 240); font-size: 0.78rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em;
	}
	.match-divider {
		background: linear-gradient(90deg, rgba(56, 189, 248, 0.35), rgba(236, 72, 153, 0.35));
		color: white; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; padding: 0.3rem 0.9rem; border-radius: 9999px; letter-spacing: 0.18em;
	}
	.series-tag { grid-column: span 3; justify-self: flex-end; font-size: 0.68rem; color: rgba(148, 163, 184, 0.7); letter-spacing: 0.15em; text-transform: uppercase; }

	/* Guide card */
	.guide-card {
		border-radius: 1.25rem; border: 1px solid rgba(148, 163, 184, 0.18);
		background: rgba(12, 20, 33, 0.9); box-shadow: 0 24px 60px rgba(8, 17, 31, 0.5);
		padding: 1.5rem; font-size: 0.78rem; color: rgba(148, 163, 184, 0.8);
	}
	.guide-card h3 { margin-bottom: 0.7rem; font-size: 0.9rem; font-weight: 600; color: rgb(226, 232, 240); }
	.guide-card ul { list-style: disc; margin-left: 1.25rem; line-height: 1.4; }

	/* Mobile tweaks */
	@media (max-width: 768px) {
		.match-tile { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto auto; gap: 0.5rem; }
		.match-divider, .series-tag { grid-column: span 2; justify-self: center; }
	}
</style>