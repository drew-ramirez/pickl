<script lang="ts">
	import BracketToolbar from '$lib/components/bracket/BracketToolbar.svelte';
	import BracketRulesBar from '$lib/components/bracket/BracketRulesBar.svelte';
	import BracketPreview from '$lib/components/bracket/BracketPreview.svelte';
	import BracketGuideCard from '$lib/components/bracket/BracketGuideCard.svelte';
	import { setCollectionId } from '$lib/stores/bracket';

	export let data: {
		collection: { collectionId: string; name: string };
		viewer?: { isCollectionAdmin?: boolean };
	};

	$: setCollectionId(data.collection.collectionId);
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	type BracketTab = 'simulator' | 'live';
	let activeTab: BracketTab = 'simulator';

	const tabs: Array<{ id: BracketTab; label: string; badge?: string }> = [
		{ id: 'simulator', label: 'Simulator', badge: 'Beta' },
		{ id: 'live', label: 'Live Brackets' }
	];

	const setTab = (tab: BracketTab) => {
		activeTab = tab;
	};
</script>

<section class="mx-auto flex max-w-[1400px] flex-col gap-6 px-6 py-10">
	<div
		class="relative overflow-hidden rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-10 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
	>
		<div class="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
			<div class="space-y-3">
				<p class="text-xs font-semibold uppercase tracking-[0.45em] text-pink-300/70">
					Tournament Control
				</p>
				<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
					{data.collection.name} Bracket Lab
				</h1>
				<p class="max-w-2xl text-sm text-slate-300">
					Run drafts through the simulator, iterate on formats, or publish a live bracket for
					your community. Switch between views using the tabs below.
				</p>
			</div>
			{#if isCollectionAdmin}
				<span
					class="inline-flex items-center gap-2 rounded-full border border-emerald-500/60 bg-emerald-500/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.35em] text-emerald-200"
				>
					<span class="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>
					Admin Mode
				</span>
			{/if}
		</div>

		<div class="mt-6 flex flex-wrap items-center gap-2">
			{#each tabs as tab}
				<button
					type="button"
					class={`group inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
						activeTab === tab.id
							? 'border-pink-500/70 bg-pink-500/15 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.35)]'
							: 'border-slate-800/80 bg-slate-900/50 text-slate-300 hover:border-slate-600 hover:text-slate-100'
					}`}
					on:click={() => setTab(tab.id)}
				>
					<span>{tab.label}</span>
					{#if tab.badge}
						<span
							class="rounded-full border border-pink-500/60 bg-pink-500/20 px-2 py-[1px] text-[10px] font-semibold uppercase tracking-[0.25em] text-pink-200"
						>
							{tab.badge}
						</span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="pointer-events-none absolute inset-x-0 top-0 z-0 h-40 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_65%)]"></div>
	</div>

	{#if activeTab === 'simulator'}
		<div class="space-y-6">
			<BracketToolbar />
			<BracketRulesBar />
			<BracketPreview />
			<BracketGuideCard />
		</div>
	{:else if activeTab === 'live'}
		<div
			class="rounded-3xl border border-slate-900/70 bg-slate-950/60 p-10 text-center text-slate-300 shadow-[0_20px_60px_rgba(8,15,33,0.45)]"
		>
			<h2 class="text-2xl font-semibold text-slate-100">Live Brackets</h2>
			<p class="mt-3 text-sm text-slate-400">
				let me cook
			</p>
			<div class="mt-6 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/70 px-4 py-1.5 text-xs uppercase tracking-[0.3em] text-slate-400">
				<span class="inline-block h-2 w-2 rounded-full bg-slate-500/70 animate-pulse"></span>
				Watch this space
			</div>
		</div>
	{/if}
</section>
