<script lang="ts">
	import { onMount } from 'svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import DraftBracketControls from '$lib/components/bracket/forms/DraftBracketControls.svelte';
	import LiveBracketHero from '$lib/components/bracket/live/LiveBracketHero.svelte';
	import { setCollectionId, getFirstRoundMatchups, setFirstRoundMatchups } from '$lib/stores/bracket';
	import {
		createLiveBracketController,
		type LiveTournamentSummary
	} from '$lib/controllers/live-bracket-controller';

	// props (runes-style)
	const { data } = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments: LiveTournamentSummary[];
			viewer?: { isCollectionAdmin?: boolean };
		};
	}>();

	const collectionId = data.collection.collectionId;
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	// keep global bracket store synced to this collection
	$effect(() => {
		setCollectionId(collectionId);
	});

	type BracketTab = 'simulator' | 'live';
	let activeTab = $state<BracketTab>('simulator');

	const tabs: Array<{ id: BracketTab; label: string; badge?: string }> = [
		{ id: 'simulator', label: 'Simulator' },
		{ id: 'live', label: 'Live Brackets' }
	];

	const setTab = (tab: BracketTab) => {
		activeTab = tab;
	};

	// live controller
	const live = createLiveBracketController({
		collectionId,
		initialTournaments: data.tournaments
	});

	const {
		tournaments,
		selectedTournamentId,
		selectedStageId, // we still read this in effects
		loadTournaments,
		selectTournament
	} = live;

	// local mirrors of what's selected
	let currentTournamentId = $state<string | null>(null);
	let activeTournament = $state<LiveTournamentSummary | null>(null);

	// first-load auto-select
	let autoSelected = $state(false);

	onMount(() => {
		loadTournaments();
	});

	// auto select the first tournament once we have data
	$effect(() => {
		if (!autoSelected) {
			const list = $tournaments;
			if (list.length) {
				autoSelected = true;
				const first = list[0];
				selectTournament(first.tournamentId, first.stages[0]?.stageId);
			}
		}
	});

	// mirror current tournament id
	$effect(() => {
		currentTournamentId = $selectedTournamentId;
	});

	// compute active tournament (and default stage) from stores
	$effect(() => {
		const list = $tournaments;
		const selTid = $selectedTournamentId;
		const selSid = $selectedStageId;

		let t: LiveTournamentSummary | null = null;

		if (Array.isArray(list) && selTid) {
			const found = list.find((tt) => tt.tournamentId === selTid);
			if (found) {
				t = found;
				// we don't need activeStage in this component right now, so skip
				// but if no stage selected, we make sure controller has one
				const stages = found.stages ?? [];
				if (stages.length && !selSid) {
					selectTournament(found.tournamentId, stages[0].stageId);
				}
			}
		}

		activeTournament = t;
	});

	function handleTournamentChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value;
		selectTournament(value.length ? value : null);
	}

	// modal-related state
	let seedingModalOpen = $state(false);
	let seedingMatches = $state<Array<{ matchId: string; label: string; a: string; b: string }>>([]);
	let seedingTeamOptions = $state<Array<{ id: string; name: string }>>([]);
	let seedingError = $state<string | null>(null);

	// which dropdown inside the modal is open, and where to place it
	let openSeedSelect = $state<{
		index: number;
		side: 'a' | 'b';
		placement: 'top' | 'bottom';
	} | null>(null);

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
		openSeedSelect = null;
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

	// open the little team dropdown, decide up/down
	function toggleSeedSelect(index: number, side: 'a' | 'b') {
		// close if same one
		if (openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === side) {
			openSeedSelect = null;
			return;
		}

		const btn = document.getElementById(`seed-select-${index}-${side}`);
		const scroll = document.getElementById('seeding-scroll');

		let placement: 'top' | 'bottom' = 'bottom';

		if (btn && scroll) {
			const btnRect = btn.getBoundingClientRect();
			const scrollRect = scroll.getBoundingClientRect();
			const spaceBelow = scrollRect.bottom - btnRect.bottom;
			const menuHeight = 210; // approximate menu height
			if (spaceBelow < menuHeight) {
				placement = 'top';
			}
		}

		openSeedSelect = { index, side, placement };
	}

	function chooseSeedTeam(index: number, side: 'a' | 'b', value: string) {
		updateSeedingMatch(index, side, value);
		openSeedSelect = null;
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
	<div class="fixed inset-0 z-[2000] flex items-center justify-center">
		<!-- backdrop -->
		<button
			type="button"
			class="absolute inset-0 z-[2000] h-full w-full bg-slate-950/75 backdrop-blur-sm"
			aria-label="Close seeding modal"
			onclick={closeSeedingModal}
			onkeydown={(e) => {
				if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					closeSeedingModal();
				}
			}}
		></button>

		<!-- modal panel -->
		<div
			class="relative z-[2001] w-full max-w-3xl rounded-3xl border border-slate-900/70 bg-slate-950/95 p-6 shadow-[0_20px_80px_rgba(8,15,33,0.75)]"
		>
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
					onclick={closeSeedingModal}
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
				<!-- scrollable body -->
				<div id="seeding-scroll" class="mt-6 max-h-[55vh] space-y-4 overflow-y-auto pr-1">
					{#each seedingMatches as match, index (match.matchId)}
						<div class="rounded-2xl border border-slate-900/60 bg-slate-950/70 p-4">
							<p class="text-sm font-semibold text-slate-200">{match.label}</p>
							<div class="mt-3 grid gap-3 sm:grid-cols-2">
								<!-- Team A -->
								<label class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
									<span>Team A</span>
									<div class="relative">
										<button
											id={`seed-select-${index}-a`}
											type="button"
											class="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800
													bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-100
													focus:border-pink-500/60 focus:outline-none"
											aria-haspopup="listbox"
											aria-expanded={openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'a'}
											onclick={() => toggleSeedSelect(index, 'a')}
										>
											<span>{seedingTeamOptions.find((o) => o.id === match.a)?.name ?? match.a}</span>
											<span class="text-slate-400">▾</span>
										</button>

										{#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'a'}
											<div
												role="listbox"
												tabindex="0"
												class={`absolute z-[2002] w-full overflow-hidden rounded-lg border border-white/10 bg-slate-950
														ring-1 ring-white/5 shadow-[0_16px_48px_rgba(0,0,0,0.45)]
														${openSeedSelect.placement === 'bottom' ? 'mt-1 top-full' : 'mb-1 bottom-full'}`}
											>
												{#each seedingTeamOptions as option}
													<button
														type="button"
														role="option"
														aria-selected={option.id === match.a}
														class={`block w-full px-3 py-2 text-left text-sm
																${option.id === match.a
																	? 'bg-white/10 text-white font-semibold'
																	: 'text-slate-200 hover:bg-white/5'}`}
														onclick={() => chooseSeedTeam(index, 'a', option.id)}
													>
														{option.name}
													</button>
												{/each}
											</div>
										{/if}
									</div>
								</label>

								<!-- Team B -->
								<label class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
									<span>Team B</span>
									<div class="relative">
										<button
											id={`seed-select-${index}-b`}
											type="button"
											class="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800
													bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-100
													focus:border-pink-500/60 focus:outline-none"
											aria-haspopup="listbox"
											aria-expanded={openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'b'}
											onclick={() => toggleSeedSelect(index, 'b')}
										>
											<span>{seedingTeamOptions.find((o) => o.id === match.b)?.name ?? match.b}</span>
											<span class="text-slate-400">▾</span>
										</button>

										{#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'b'}
											<div
												role="listbox"
												tabindex="0"
												class={`absolute z-[2002] w-full overflow-hidden rounded-lg border border-white/10 bg-slate-950
														ring-1 ring-white/5 shadow-[0_16px_48px_rgba(0,0,0,0.45)]
														${openSeedSelect.placement === 'bottom' ? 'mt-1 top-full' : 'mb-1 bottom-full'}`}
											>
												{#each seedingTeamOptions as option}
													<button
														type="button"
														role="option"
														aria-selected={option.id === match.b}
														class={`block w-full px-3 py-2 text-left text-sm
																${option.id === match.b
																	? 'bg-white/10 text-white font-semibold'
																	: 'text-slate-200 hover:bg-white/5'}`}
														onclick={() => chooseSeedTeam(index, 'b', option.id)}
													>
														{option.name}
													</button>
												{/each}
											</div>
										{/if}
									</div>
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
					onclick={closeSeedingModal}
				>
					Cancel
				</button>
				<button
					type="button"
					class="rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 hover:border-emerald-400 disabled:opacity-40"
					onclick={saveSeeding}
					disabled={seedingMatches.length === 0}
				>
					Save Matchups
				</button>
			</div>
		</div>
	</div>
{/if}
