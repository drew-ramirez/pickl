<script lang="ts">
	import { onMount } from 'svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import DraftBracketControls from '$lib/components/bracket/forms/DraftBracketControls.svelte';
import LiveBracketHero from '$lib/components/bracket/live/LiveBracketHero.svelte';
import SeedingModal from '$lib/components/bracket/SeedingModal.svelte';
import { setCollectionId } from '$lib/stores/bracket';
import {
	createLiveBracketController,
	type LiveTournamentSummary
} from '$lib/controllers/live-bracket-controller';
import { getProfileIconUrl } from '$lib/utils/riot-assets';

	// runes props
	const { data } = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments: LiveTournamentSummary[];
			viewer?: { isCollectionAdmin?: boolean };
		};
	}>();

	const collectionId = data.collection.collectionId;
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	// sync bracket store to collection
	$effect(() => {
		setCollectionId(collectionId);
	});

	type BracketTab = 'simulator' | 'live';
	let activeTab = $state<BracketTab>('simulator');

	const tabs: Array<{ id: BracketTab; label: string }> = [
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
		selectedStageId,
		loadTournaments,
		selectTournament
	} = live;

	// local mirrors
let currentTournamentId = $state<string | null>(null);
let activeTournament = $state<LiveTournamentSummary | null>(null);
let featuredTournamentIcon = $state<string | null>(null);

	// seeding modal visibility
	let seedingModalOpen = $state(false);

	onMount(() => {
		loadTournaments();
	});

	// auto-select first tournament once
	let autoSelected = $state(false);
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

	// mirror ids
	$effect(() => {
		currentTournamentId = $selectedTournamentId;
	});

	// compute active tournament (and ensure stage)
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
		const tournament = t;
		let iconUrl: string | null = null;

		if (tournament?.teams?.length) {
			for (const team of tournament.teams) {
				if (!team?.players?.length) continue;
				for (const player of team.players) {
					const iconId = player?.profileIconId;
					if (typeof iconId === 'number' && Number.isFinite(iconId)) {
						console.info('[bracket] using tournament profile icon', {
							tournament: tournament.tournamentId,
							player: player.riotId ?? player.twitchUsername ?? player.role,
							iconId
						});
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
</script>

<section class="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 pt-4 pb-10">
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
		featuredIconUrl={featuredTournamentIcon}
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

<!-- pulled-out modal -->
<SeedingModal
	open={seedingModalOpen}
	tournament={activeTournament}
	on:close={closeSeedingModal}
/>
