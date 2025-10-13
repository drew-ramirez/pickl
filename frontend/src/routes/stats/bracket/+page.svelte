<script lang="ts">
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketRulesBar from '$lib/components/bracket/BracketRulesBar.svelte';
	import BracketToolbar from '$lib/components/bracket/BracketToolbar.svelte';
	import type {
		BracketPreview as BracketPreviewData,
		DoubleBracket,
		FormatConfig,
		FormatId,
		PresetConfig,
		RoundChip,
		RoundMatch,
		SeriesId,
		SeriesOption,
		SingleRound,
		SwissRound
	} from '$lib/components/bracket/types';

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

	const buildSingleElimination = (): BracketPreviewData => {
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

	const buildDoubleElimination = (): BracketPreviewData => {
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

	const buildSwiss = (): BracketPreviewData => {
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

	const buildPreview = (): BracketPreviewData => {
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

	let bracketPreview: BracketPreviewData = buildPreview();
	$: bracketPreview = buildPreview();

	let roundChips: RoundChip[] = computeRoundChips();
	$: roundChips = computeRoundChips();

	let defaultSeriesLabel = getSeriesOption(selectedSeriesId).label;
	$: defaultSeriesLabel = getSeriesOption(selectedSeriesId).label;

	/* ===========================
	   New: presets + rules chips
	   =========================== */

	const presets: PresetConfig[] = [
		{ id: 'lcs_bo5_final', label: 'LCS (Bo5 Final)', fmt: 'single', series: 'bo3' },
		{ id: 'msi_double', label: 'MSI (Double Elim)', fmt: 'double', series: 'bo5' },
		{ id: 'worlds_swiss', label: 'Worlds (Swiss)', fmt: 'swiss', series: 'bo1' }
	];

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

	function computeRoundChips(): RoundChip[] {
		if (bracketPreview.type === 'single') {
			return bracketPreview.rounds.map((r) => ({
				key: r.key,
				title: r.title,
				current: currentOverride(r.key, r.defaultSeriesId),
				fallback: r.defaultSeriesId,
				fallbackLabel: getSeriesOption(r.defaultSeriesId).label
			}));
		}
		if (bracketPreview.type === 'double') {
			return [
				...bracketPreview.data.winners.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId,
					fallbackLabel: getSeriesOption(r.defaultSeriesId).label
				})),
				...bracketPreview.data.losers.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId,
					fallbackLabel: getSeriesOption(r.defaultSeriesId).label
				})),
				...bracketPreview.data.finals.map((r) => ({
					key: r.key,
					title: r.title,
					current: currentOverride(r.key, r.defaultSeriesId),
					fallback: r.defaultSeriesId,
					fallbackLabel: getSeriesOption(r.defaultSeriesId).label
				}))
			];
		}
		// swiss
		return bracketPreview.rounds.map((s) => ({
			key: s.key,
			title: s.record,
			current: currentOverride(s.key, s.defaultSeriesId),
			fallback: s.defaultSeriesId,
			fallbackLabel: getSeriesOption(s.defaultSeriesId).label
		}));
	}

	function applyToAll(id: SeriesId) {
		const next: Record<string, SeriesId> = {};
		for (const c of roundChips) next[c.key] = id;
		roundSeriesOverrides = next;
	}

function resetOverrides() {
	roundSeriesOverrides = {};
}

const triggerExport = () => {
	// Placeholder: wire into export workflow when ready.
};
</script>

<section class="bracket-page">
	<BracketToolbar
		{formats}
		{currentFormat}
		{availableSeries}
		{presets}
		bind:selectedFormatId
		bind:selectedSeriesId
		bind:teamCount
		on:preset={({ detail }) => applyPreset(detail)}
		on:export={triggerExport}
	/>

	<BracketRulesBar
		chips={roundChips}
		{availableSeries}
		on:overrideChange={({ detail }) => updateSeriesOverride(detail.key, detail.value)}
		on:applyToAll={() => applyToAll(selectedSeriesId)}
		on:resetOverrides={resetOverrides}
	/>

	<BracketPreview
		preview={bracketPreview}
		formatName={currentFormat.name}
		{teamCount}
		defaultSeriesLabel={defaultSeriesLabel}
		on:exportStructure={triggerExport}
	/>

	<BracketGuideCard />
</section>

<style>
	.bracket-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
</style>
