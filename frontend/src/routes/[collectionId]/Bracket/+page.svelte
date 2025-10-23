<script lang="ts">
	import BracketToolbar from '$lib/components/bracket/BracketToolbar.svelte';
	import BracketRulesBar from '$lib/components/bracket/BracketRulesBar.svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import { setCollectionId } from '$lib/stores/bracket';

	export let data: { collection: { collectionId: string; name: string } };

	$: setCollectionId(data.collection.collectionId);
</script>

<section class="mx-auto max-w-[1400px] space-y-5 px-6 py-10">
	<header class="flex flex-col gap-2">
		<p class="text-xs font-semibold tracking-[0.45em] text-slate-500 uppercase">
			Tournament Brackets
		</p>
		<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
			{data.collection.name} Bracket
		</h1>
	</header>

	<!-- controls -->
	<BracketToolbar />

	<!-- rules for the rounds -->
	<BracketRulesBar />

	<!-- bracket preview section -->
	<BracketPreview />

	<!-- bracket info -->
	<BracketGuideCard />
</section>

<style>
	:global(html) {
		background-color: #0a0c14;
		color: #fff;
	}

	section {
		animation: fadeIn 0.3s ease-in-out;
	}

	@keyframes fadeIn {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}
</style>
