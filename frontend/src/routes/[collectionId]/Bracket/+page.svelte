<script lang="ts">
	import { onMount } from 'svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import DraftBracketControls from '$lib/components/bracket/forms/DraftBracketControls.svelte';
	import { setCollectionId } from '$lib/stores/bracket';
	import {
		createLiveBracketController,
		type LiveTournamentSummary
	} from '$lib/controllers/live-bracket-controller';

	import { applyLiveToPreview, snapshotSimulator, restoreSimulator } from '$lib/utils/liveToBracket';
	
	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: LiveTournamentSummary[];
		viewer?: { isCollectionAdmin?: boolean };
	};

	// scope the collection id to the store
	$: setCollectionId(data.collection.collectionId);

	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	type BracketTab = 'simulator' | 'live';
	let activeTab: BracketTab = 'simulator';

	const tabs: Array<{ id: BracketTab; label: string; badge?: string }> = [
		{ id: 'simulator', label: 'Simulator' },
		{ id: 'live', label: 'Live Brackets' }
	];

	const setTab = (tab: BracketTab) => (activeTab = tab);

	const live = createLiveBracketController({
		collectionId: data.collection.collectionId,
		initialTournaments: data.tournaments
	});

	const {
		tournaments,
		loading: liveLoading,
		error: liveError,
		selectedTournamentId,
		selectedStageId,
		loadTournaments,
		selectTournament
	} = live;

	let autoSelected = false;
	let currentTournamentId: string | null = null;
	let currentStageId: string | null = null;

	// nullable so the template can guard access safely
	let activeTournament: LiveTournamentSummary | null = null;
	let activeStage: LiveTournamentSummary['stages'][number] | null = null;

	// UI local
	let teamsOpen = false;
	let simSnapshot: any = null;

	onMount(() => {
		loadTournaments();
	});

	// Auto-select first tournament/stage once they load
	$: if (!autoSelected) {
		const list = $tournaments;
		if (list.length) {
			autoSelected = true;
			const first = list[0];
			selectTournament(first.tournamentId, first.stages[0]?.stageId);
		}
	}

	// mirror selected ids for the <select> bindings
	$: currentTournamentId = $selectedTournamentId;
	$: currentStageId = $selectedStageId;

	// Safely derive the active tournament & stage
	$: {
		const list = $tournaments;
		const selectedId = $selectedTournamentId;

		let tournament: LiveTournamentSummary | null = null;
		let stage: LiveTournamentSummary['stages'][number] | null = null;

		if (Array.isArray(list) && selectedId) {
			const found = list.find((t) => t.tournamentId === selectedId) ?? null;
			if (found) {
				tournament = found;
				if (Array.isArray(found.stages) && found.stages.length > 0) {
					stage = found.stages.find((s) => s.stageId === $selectedStageId) ?? found.stages[0];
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

	// --- Adapter hooks: keep simulator pristine & feed live into preview ---

	// Snapshot on enter Live; restore when leaving
	$: if (activeTab === 'live') {
		if (!simSnapshot) simSnapshot = snapshotSimulator();
	} else {
		if (simSnapshot) {
			restoreSimulator(simSnapshot);
			simSnapshot = null;
		}
	}

	// Push live data into the preview stores whenever selection changes
	$: if (activeTab === 'live' && activeTournament) {
		applyLiveToPreview(activeTournament, activeStage ?? undefined);
	}
</script>

<section class="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 py-10">
	<!-- HERO / HEADER -->
	<div
		class="relative overflow-hidden rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-5 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
	>
		<div class="relative z-10 flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
			<div class="space-y-3">
				<p class="text-xs font-semibold tracking-[0.45em] text-pink-300/70 uppercase">Tournament Control</p>
				<h1 class="text-3xl font-semibold tracking-tight text-slate-100">{data.collection.name} Bracket Lab</h1>
				<p class="max-w-2xl text-sm text-slate-300">Simulate brackets or manage live tournament brackets.</p>
			</div>
			{#if isCollectionAdmin}
				<span
					class="rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]"
				>
					Admin Mode
				</span>
			{/if}
		</div>

		<!-- Tabs -->
		<div class="mt-6 flex flex-wrap items-center gap-2">
			{#each tabs as tab}
				<button
					type="button"
					class={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
						activeTab === tab.id
							? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]'
							: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
					}`}
					on:click={() => setTab(tab.id)}
				>
					<span>{tab.label}</span>
					{#if tab.badge}
						<span
							class="rounded-full border border-pink-500/60 bg-pink-500/20 px-2 py-[1px] text-[10px] font-semibold tracking-[0.25em] text-pink-200 uppercase"
						>
							{tab.badge}
						</span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="pointer-events-none absolute inset-x-0 top-0 z-0 h-34 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_70%)]"></div>
	</div>

	{#if activeTab === 'simulator'}
		<div class="space-y-6">
			<DraftBracketControls />
			<BracketPreview />
			<BracketGuideCard />
		</div>

	{:else if activeTab === 'live'}
		<!-- LIVE: compact, de-chunked layout -->
		<div class="space-y-4">
			<!-- Sticky compact control bar -->
			<div
				class="sticky top-14 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/60 bg-slate-950/70 px-3 py-2 shadow-[0_8px_30px_rgba(8,15,33,0.35)] backdrop-blur"
			>
				<label class="flex items-center gap-2 text-[11px] font-semibold tracking-[0.25em] text-slate-400 uppercase">
					<select
						class="h-8 w-[20rem] max-w-full rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 text-xs text-slate-100 focus:border-pink-500/60 focus:outline-none"
						on:change={handleTournamentChange}
						value={currentTournamentId ?? ''}
					>
						<option value="">Select tournament…</option>
						{#each $tournaments as tournament}
							<option value={tournament.tournamentId}>{tournament.name}</option>
						{/each}
					</select>
				</label>

				{#if activeTournament && (activeTournament.stages?.length ?? 0) > 1}
					<label class="ml-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.25em] text-slate-400 uppercase">
						<span class="rounded-full bg-slate-800/60 px-2 py-[3px] text-[10px] text-slate-300">Stage</span>
						<select
							class="h-8 w-56 max-w-full rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 text-xs text-slate-100 focus:border-pink-500/60 focus:outline-none"
							on:change={handleStageChange}
							value={currentStageId ?? ''}
						>
							{#each activeTournament.stages as stage}
								<option value={stage.stageId}>{stage.name}</option>
							{/each}
						</select>
					</label>
				{/if}

				<div class="ml-auto flex items-center gap-2">
					<button
						type="button"
						class="inline-flex h-8 items-center gap-2 rounded-full border border-slate-800 bg-slate-900/60 px-3 text-[11px] font-semibold uppercase tracking-[0.25em] text-slate-300 hover:border-pink-500/50 hover:text-pink-200"
						on:click={loadTournaments}
						disabled={$liveLoading}
					>
						{#if $liveLoading}
							<span class="inline-flex h-2 w-2 animate-ping rounded-full bg-pink-400"></span> Refreshing…
						{:else}
							Refresh
						{/if}
					</button>
					{#if $liveError}
						<span class="text-xs text-rose-300">{$liveError}</span>
					{/if}
				</div>
			</div>

			<!-- Summary + teams (condensed, collapsible) -->
			{#if activeTournament}
				<section class="rounded-2xl border border-slate-800/60 bg-slate-950/50 px-4 py-3">
					<header class="flex flex-wrap items-center gap-2">
						<h2 class="text-base font-semibold text-slate-100">{activeTournament.name}</h2>
						{#if activeStage}
							<span class="rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-0.5 text-[11px] text-slate-300">
								Stage: {activeStage.name}
							</span>
							<span class="rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-0.5 text-[11px] text-slate-300">
								Format: {activeStage.format ?? 'single-elim'}
							</span>
						{/if}
						<span class="rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-0.5 text-[11px] text-slate-300">
							{(activeTournament?.teams?.length ?? 0)} Teams
						</span>

						<button
							type="button"
							class="ml-auto inline-flex items-center rounded-full border border-slate-800 bg-slate-900/60 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-slate-700"
							on:click={() => (teamsOpen = !teamsOpen)}
						>
							{teamsOpen ? 'Hide teams' : 'Show teams'}
						</button>
					</header>

					{#if teamsOpen}
						<ul class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
							{#each activeTournament?.teams ?? [] as team}
								<li class="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
									<p class="text-[13px] font-semibold text-slate-100">{team.name ?? team.id}</p>
								</li>
							{/each}
						</ul>
					{/if}
				</section>

				<!-- Bracket canvas: your BracketPreview already supports single/double/swiss -->
				<section class="overflow-auto rounded-2xl border border-slate-800/60 bg-slate-950/60 p-3">
					<BracketPreview />
				</section>
			{:else if !$tournaments.length && !$liveLoading}
				<p class="mt-2 text-sm text-slate-400">
					No tournaments with saved rosters yet. Use the Draft Board to create one, then return here to configure the live bracket.
				</p>
			{/if}
		</div>
	{/if}
</section>
