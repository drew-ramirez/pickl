<script lang="ts">
	import { onMount } from 'svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import DraftBracketControls from '$lib/components/bracket/forms/DraftBracketControls.svelte';
	import LiveBracketHero from '$lib/components/bracket/live/LiveBracketHero.svelte';
	import LiveBracketPanel from '$lib/components/bracket/live/LiveBracketPanel.svelte';
	import { setCollectionId, getFirstRoundMatchups, setFirstRoundMatchups } from '$lib/stores/bracket';
	import {
		createLiveBracketController,
		type LiveTournamentSummary
	} from '$lib/controllers/live-bracket-controller';

	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: LiveTournamentSummary[];
		viewer?: { isCollectionAdmin?: boolean };
	};

	const collectionId = data.collection.collectionId;
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	$: setCollectionId(collectionId);

	type BracketTab = 'simulator' | 'live';
	let activeTab: BracketTab = 'simulator';

	const tabs: Array<{ id: BracketTab; label: string; badge?: string }> = [
		{ id: 'simulator', label: 'Simulator' },
		{ id: 'live', label: 'Live Brackets', badge: 'Beta' }
	];

	const setTab = (tab: BracketTab) => {
		activeTab = tab;
	};

	const live = createLiveBracketController({
		collectionId,
		initialTournaments: data.tournaments
	});

	const {
		tournaments,
		selectedTournamentId,
		selectedStageId,
		loadTournaments,
		selectTournament
	} = live;

	let autoSelected = false;
	let currentTournamentId: string | null = null;
	let currentStageId: string | null = null;
	let activeTournament: LiveTournamentSummary | null = null;
	let activeStage: LiveTournamentSummary['stages'][number] | null = null;
	let seedingModalOpen = false;
	let seedingMatches: Array<{ matchId: string; label: string; a: string; b: string }> = [];
	let seedingTeamOptions: Array<{ id: string; name: string }> = [];
	let seedingError: string | null = null;

	onMount(() => {
		loadTournaments();
	});

	$: if (!autoSelected) {
		const list = $tournaments;
		if (list.length) {
			autoSelected = true;
			const first = list[0];
			selectTournament(first.tournamentId, first.stages[0]?.stageId);
		}
	}

	$: currentTournamentId = $selectedTournamentId;
	$: currentStageId = $selectedStageId;

	$: {
		const list = $tournaments;
		const selectedId = $selectedTournamentId;
		let tournament: LiveTournamentSummary | null = null;
		let stage: LiveTournamentSummary['stages'][number] | null = null;

		if (Array.isArray(list) && selectedId) {
			const found = list.find((t) => t.tournamentId === selectedId);
			if (found) {
				tournament = found;
				if (Array.isArray(found.stages) && found.stages.length > 0) {
					const selectedStage = found.stages.find((s) => s.stageId === $selectedStageId);
					stage = selectedStage ?? found.stages[0];
				}
			}
		}

		activeTournament = tournament;
		activeStage = stage;
	}

	function handleTournamentChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value;
		selectTournament(value.length ? value : null);
	}

	function handleStageChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value;
		if (!currentTournamentId) return;
		selectTournament(currentTournamentId, value.length ? value : null);
	}

	function openSeedingModal() {
		if (!activeTournament) return;
		const snapshot = getFirstRoundMatchups();
		if (!snapshot.length) {
			seedingError = 'No first-round matches available for this bracket.';
			seedingMatches = [];
			seedingTeamOptions = [];
			seedingModalOpen = true;
			return;
		}

		seedingMatches = snapshot.map((match) => ({
			matchId: match.matchId,
			label: match.label,
			a: match.a ?? 'BYE',
			b: match.b ?? 'BYE'
		}));

		seedingTeamOptions = [
			...(activeTournament.teams ?? []).map((team, index) => ({
				id: team.id ?? `team-${index + 1}`,
				name: team.name ?? `Team ${index + 1}`
			})),
			{ id: 'BYE', name: 'BYE' }
		];

		seedingError = null;
		seedingModalOpen = true;
	}

	function closeSeedingModal() {
		seedingModalOpen = false;
		seedingError = null;
	}

	function updateSeedingMatch(index: number, field: 'a' | 'b', value: string) {
		seedingMatches = seedingMatches.map((entry, i) =>
			i === index ? { ...entry, [field]: value || 'BYE' } : entry
		);
	}

	function saveSeeding() {
		const seen = new Set<string>();

		for (const match of seedingMatches) {
			for (const selection of [match.a, match.b]) {
				if (!selection || selection === 'BYE') continue;
				if (seen.has(selection)) {
					seedingError = 'Each team can only appear once in the first round.';
					return;
				}
				seen.add(selection);
			}
		}

		setFirstRoundMatchups(
			seedingMatches.map((match) => ({
				matchId: match.matchId,
				a: match.a && match.a.length ? match.a : 'BYE',
				b: match.b && match.b.length ? match.b : 'BYE'
			}))
		);

		closeSeedingModal();
	}
</script>

<section class="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 py-10">
	<LiveBracketHero
		{tabs}
		{activeTab}
		onSetTab={setTab}
		collectionName={data.collection.name}
		isCollectionAdmin={isCollectionAdmin}
		currentTournamentId={currentTournamentId}
		tournaments={$tournaments}
		onTournamentChange={handleTournamentChange}
		showTournamentSelect={activeTab === 'live'}
		on:configure={openSeedingModal}
	/>

	{#if activeTab === 'simulator'}
		<div class="space-y-6">
			<DraftBracketControls />
			<BracketPreview />
			<BracketGuideCard />
		</div>
	{:else}

		{#if isCollectionAdmin}
			<DraftBracketControls showAdvanced={false} />
		{/if}

		{#if activeTournament}
			<BracketPreview />
		{/if}
	{/if}
</section>

{#if seedingModalOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm">
		<div class="w-full max-w-3xl rounded-3xl border border-slate-900/70 bg-slate-950/95 p-6 shadow-[0_20px_80px_rgba(8,15,33,0.55)]">
			<header class="flex items-start justify-between gap-3">
				<div>
					<h2 class="text-xl font-semibold text-slate-100">Configure First-Round Matchups</h2>
					<p class="text-sm text-slate-400">
						Assign which teams play in the opening round. Select BYE for empty slots.
					</p>
				</div>
				<button
					type="button"
					class="rounded-full border border-slate-700/60 p-2 text-slate-300 hover:text-slate-100"
					on:click={closeSeedingModal}
					aria-label="Close"
				>
					<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
						<path
							fill-rule="evenodd"
							d="M5.22 5.22a.75.75 0 011.06 0L10 8.94l3.72-3.72a.75.75 0 111.06 1.06L11.06 10l3.72 3.72a.75.75 0 11-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 11-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 010-1.06z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>
			</header>

			{#if seedingMatches.length === 0}
				<p class="mt-6 rounded-xl border border-slate-800/70 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
					No first-round matches are available for this bracket stage.
				</p>
			{:else}
				<div class="mt-6 max-h-[55vh] space-y-4 overflow-y-auto pr-1">
					{#each seedingMatches as match, index (match.matchId)}
						<div class="rounded-2xl border border-slate-900/60 bg-slate-950/70 p-4">
							<p class="text-sm font-semibold text-slate-200">{match.label}</p>
							<div class="mt-3 grid gap-3 sm:grid-cols-2">
								<label class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
									<span>Team A</span>
									<select
										class="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none"
										on:change={(event) =>
											updateSeedingMatch(index, 'a', (event.target as HTMLSelectElement).value)}
										value={match.a}
									>
										{#each seedingTeamOptions as option}
											<option value={option.id}>{option.name}</option>
										{/each}
									</select>
								</label>

								<label class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
									<span>Team B</span>
									<select
										class="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none"
										on:change={(event) =>
											updateSeedingMatch(index, 'b', (event.target as HTMLSelectElement).value)}
										value={match.b}
									>
										{#each seedingTeamOptions as option}
											<option value={option.id}>{option.name}</option>
										{/each}
									</select>
								</label>
							</div>
						</div>
					{/each}
				</div>
			{/if}

			{#if seedingError}
				<p class="mt-4 text-sm text-rose-300">{seedingError}</p>
			{/if}

			<div class="mt-6 flex justify-end gap-3">
				<button
					type="button"
					class="rounded-lg border border-slate-700/70 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-slate-500"
					on:click={closeSeedingModal}
				>
					Cancel
				</button>
				<button
					type="button"
					class="rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 hover:border-emerald-400 disabled:opacity-40"
					on:click={saveSeeding}
					disabled={seedingMatches.length === 0}
				>
					Save Matchups
				</button>
			</div>
		</div>
	</div>
{/if}
