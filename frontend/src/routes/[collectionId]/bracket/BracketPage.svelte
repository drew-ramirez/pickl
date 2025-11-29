<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import DraftBracketControls from '$lib/components/bracket/forms/DraftBracketControls.svelte';
	import LiveBracketHero from '$lib/components/bracket/live/LiveBracketHero.svelte';
	import SeedingModal from '$lib/components/bracket/SeedingModal.svelte';
	import { setCollectionId, hasUnsavedResults, hasUnsavedRoundRules } from '$lib/stores/bracket';
	import {
		createLiveBracketController,
		type LiveTournamentSummary
	} from '$lib/controllers/live-bracket-controller';
	import { getProfileIconUrl } from '$lib/utils/riot-assets';

	type IncomingTournament =
		| LiveTournamentSummary
		| (Omit<LiveTournamentSummary, 'updatedAt'> & { updatedAt?: Date | null });

	const props = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments?: IncomingTournament[];
			viewer?: { isCollectionAdmin?: boolean } | null;
			[key: string]: unknown;
		};
	}>();
	const { data } = props;

	const normalizedTournaments: LiveTournamentSummary[] = (data.tournaments ?? []).map(
		(t: IncomingTournament): LiveTournamentSummary => ({
			...t,
			updatedAt: t.updatedAt
				? typeof t.updatedAt === 'string'
					? t.updatedAt
					: t.updatedAt.toISOString()
				: null
		})
	);

	const collectionId = data.collection.collectionId;
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	$effect(() => {
		setCollectionId(collectionId);
	});

	type BracketTab = 'simulator' | 'live';
	let activeTab = $state<BracketTab>('live');

	const bracketTabs = (): Array<{
		id: BracketTab;
		label: string;
		href: string;
		disabled?: boolean;
		tooltip?: string;
	}> => {
		const baseHref = `/${collectionId}/bracket`;
		const tournamentParam = $page.url.searchParams.get('tournamentId');
		const liveHref = tournamentParam
			? `${baseHref}/live?tournamentId=${tournamentParam}`
			: `${baseHref}/live`;
		return [
			{ id: 'live' as BracketTab, label: 'Live Brackets', href: liveHref },
			{
				id: 'simulator' as BracketTab,
				label: 'Simulator',
				href: baseHref,
				disabled: true,
				tooltip: 'Refining simulator WIP'
			}
		];
	};

	const computeTab = (): BracketTab =>
		$page.url.pathname.endsWith('/live') ? 'live' : 'simulator';

	$effect(() => {
		const next = computeTab();
		if (activeTab !== next) {
			activeTab = next;
		}
	});

	const setTab = (tab: BracketTab) => {
		if (tab === 'simulator') return;
		activeTab = tab;
	};

	const live = createLiveBracketController({
		collectionId,
		initialTournaments: normalizedTournaments
	});

	const {
		tournaments,
		selectedTournamentId,
		selectedStageId,
		loadTournaments,
		selectTournament,
		saveResults,
		savingResults,
		resultsError
	} = live;

	let saveStatus = $state<'idle' | 'success' | 'error'>('idle');

	let currentTournamentId = $state<string | null>(null);
	let currentStageId = $state<string | null>(null);
	let activeTournament = $state<LiveTournamentSummary | null>(null);
	let featuredTournamentIcon = $state<string | null>(null);

	let seedingModalOpen = $state(false);

	onMount(() => {
		loadTournaments();
	});

	let autoSelected = $state(false);
	$effect(() => {
		if (autoSelected) return;
		const list = $tournaments;
		if (!list.length) return;

		const desiredId = $page.url.searchParams.get('tournamentId');
		const initial =
			(desiredId ? list.find((tt) => tt.tournamentId === desiredId) : null) ?? list[0];
		if (!initial) return;

		autoSelected = true;
		selectTournament(initial.tournamentId, initial.stages[0]?.stageId);
	});

	$effect(() => {
		if (activeTab !== 'live') return;
		const desiredId = $page.url.searchParams.get('tournamentId');
		if (!desiredId) return;

		const current = $selectedTournamentId;
		if (current === desiredId) return;

		const list = $tournaments;
		const match = list.find((tt) => tt.tournamentId === desiredId);
		if (!match) return;

		selectTournament(match.tournamentId, match.stages[0]?.stageId);
	});

	$effect(() => {
		currentTournamentId = $selectedTournamentId;
	});

	$effect(() => {
		const list = $tournaments;
		const selTid = $selectedTournamentId;
		const selSid = $selectedStageId;

		let t: LiveTournamentSummary | null = null;

		if (Array.isArray(list) && selTid) {
			const found = list.find((tt) => tt.tournamentId === selTid);
			if (found) {
				t = found;
				const stages = found.stages ?? [];
				if (stages.length && !selSid) {
					selectTournament(found.tournamentId, stages[0].stageId);
				}
			}
		}

		activeTournament = t;
		currentStageId = selSid ?? t?.stages?.[0]?.stageId ?? null;
		const tournament = t;
		let iconUrl: string | null = null;

		if (tournament?.teams?.length) {
			for (const team of tournament.teams) {
				if (!team?.players?.length) continue;
				for (const player of team.players) {
					const iconId = player?.profileIconId;
					if (typeof iconId === 'number' && Number.isFinite(iconId)) {
						iconUrl = getProfileIconUrl(iconId);
						break;
					}
				}
				if (iconUrl) break;
			}
		}

		featuredTournamentIcon = iconUrl;
	});

	function handleTournamentChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value;
		selectTournament(value.length ? value : null);
	}

	function openSeedingModal() {
		seedingModalOpen = true;
	}

	function closeSeedingModal() {
		seedingModalOpen = false;
	}

	async function handleSaveResults() {
		if (!activeTournament) return;
		if ($savingResults) return;
		saveStatus = 'idle';
		try {
			const saved = await saveResults();
			if (saved) {
				saveStatus = 'success';
				setTimeout(() => {
					if (saveStatus === 'success') {
						saveStatus = 'idle';
					}
				}, 3000);
			}
		} catch (err) {
			console.error(err);
			saveStatus = 'error';
		}
	}
</script>

<section class="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 pt-4 pb-10">
	<LiveBracketHero
		tabs={bracketTabs()}
		{activeTab}
		onSetTab={setTab}
		collectionName={data.collection.name}
		{isCollectionAdmin}
		{currentTournamentId}
		tournaments={$tournaments}
		onTournamentChange={handleTournamentChange}
		showTournamentSelect={activeTab === 'live'}
		on:configure={openSeedingModal}
	/>

	{#if activeTab === 'simulator'}
		<div class="space-y-6">
			<DraftBracketControls />
			<BracketPreview editable={isCollectionAdmin} />
			<BracketGuideCard />
		</div>
	{:else}
		{#if isCollectionAdmin}
			<DraftBracketControls showAdvanced={false} />
		{/if}

		{#if activeTournament}
			<BracketPreview editable={isCollectionAdmin} />
		{/if}
	{/if}
</section>

{#if isCollectionAdmin && activeTab === 'live'}
	<div class="mx-auto flex w-full max-w-[1400px] justify-end px-6 pb-4">
		<div class="flex items-center gap-3">
			{#if saveStatus === 'success'}
				<span class="text-sm text-emerald-300">Live results saved.</span>
			{:else if saveStatus === 'error'}
				<span class="text-sm text-rose-300">Failed to save results.</span>
			{:else if $resultsError}
				<span class="text-sm text-rose-300">{$resultsError}</span>
			{/if}
			<button
				type="button"
				class="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
				onclick={handleSaveResults}
				disabled={(!$hasUnsavedResults && !$hasUnsavedRoundRules) ||
					$savingResults ||
					!activeTournament}
			>
				{#if $savingResults}
					Saving…
				{:else}
					Save Live Results
				{/if}
			</button>
		</div>
	</div>
{/if}

<SeedingModal
	open={seedingModalOpen}
	tournament={activeTournament}
	{collectionId}
	stageId={currentStageId}
	on:close={closeSeedingModal}
/>
