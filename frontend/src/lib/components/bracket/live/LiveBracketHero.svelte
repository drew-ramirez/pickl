<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import PageHero from '$lib/components/layout/PageHero.svelte';
	import ScopeDropdown from '$lib/components/layout/ScopeDropdown.svelte';

	type Tab = {
		id: 'simulator' | 'live';
		label: string;
		badge?: string;
		href: string;
		disabled?: boolean;
		tooltip?: string;
	};

	export let tabs: Tab[];
	export let activeTab: Tab['id'];
	export let onSetTab: (tab: Tab['id']) => void;
	export let collectionName: string;
	export let isCollectionAdmin = false;
	export let showTournamentSelect = false;
	export let tournaments: Array<{ tournamentId: string; name: string }> = [];
	export let currentTournamentId: string | null = null;
	export let onTournamentChange: (event: Event) => void = () => {};
	export let featuredIconUrl: string | null = null;

	const dispatch = createEventDispatcher<{ configure: void }>();
	const emitConfigure = () => dispatch('configure');

	const defaultTournamentLabel = 'Tournament';

	$: tournamentItems = [
		{ type: 'option' as const, value: '', label: defaultTournamentLabel },
		...tournaments.map((t) => ({ type: 'option' as const, value: t.tournamentId, label: t.name }))
	];

	function selectTournament(tournamentId: string) {
		onTournamentChange({ target: { value: tournamentId } } as unknown as Event);
	}
</script>

<PageHero
	eyebrow="Tournament Control"
	title={`${collectionName} Bracket Lab`}
	subtitle="Simulate brackets or manage live tournament brackets."
	featuredIconUrl={featuredIconUrl}
>
	{#if isCollectionAdmin}
		{#snippet rightActions()}
			<span
				class="inline-flex items-center gap-2 rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-[0.3em] text-emerald-200 uppercase shadow-[0_0_18px_rgba(16,185,129,0.25)]"
			>
				Admin Mode
			</span>
		{/snippet}
	{/if}

	<div class="flex flex-wrap items-center justify-between gap-4">
		<div class="flex items-center gap-2">
			{#each tabs as tab}
				<button
					type="button"
					class={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
						tab.disabled
							? 'cursor-not-allowed border-slate-800 bg-slate-900/30 text-slate-500'
							: activeTab === tab.id
								? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]'
								: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
					}`}
					aria-current={activeTab === tab.id ? 'page' : undefined}
					on:click={() => !tab.disabled && onSetTab(tab.id)}
					title={tab.tooltip}
					aria-disabled={tab.disabled}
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

		{#if showTournamentSelect && tournaments.length}
			<div class="flex items-center gap-2">
				<span class="text-xs font-semibold tracking-[0.35em] text-slate-400 uppercase">
					Select
				</span>
				<ScopeDropdown
					label="Tournament"
					items={tournamentItems}
					value={currentTournamentId ?? ''}
					on:select={({ detail }) => selectTournament(detail.value)}
				/>

				{#if isCollectionAdmin}
					<button
						type="button"
						class="inline-flex items-center rounded-full border border-slate-800 bg-slate-900/60 p-2 text-slate-300 hover:border-pink-500/50 hover:text-pink-200"
						on:click={emitConfigure}
						aria-label="Configure first round"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							viewBox="0 0 100 100"
							fill="currentColor"
							class="h-4 w-4"
							aria-hidden="true"
						>
							<path
								d="M90,55L90,45L79.63,43.139L75.803,33.9L81.82,25.251L74.749,18.18L66.1,24.197L56.861,20.37L55,10L45,10L43.139,20.37L33.9,24.197L25.251,18.18L18.18,25.251L24.197,33.9L20.37,43.139L10,45L10,55L20.37,56.861L24.197,66.1L18.18,74.749L25.251,81.82L33.9,75.803L43.139,79.63L45,90L55,90L56.861,79.63L66.1,75.803L74.749,81.82L81.82,74.749L75.803,66.1L79.63,56.861L90,55ZM50,70C38.954,70,30,61.046,30,50C30,38.954,38.954,30,50,30S70,38.954,70,50C70,61.046,61.046,70,50,70Z"
							/>
						</svg>
					</button>
				{/if}
			</div>
		{/if}
	</div>
</PageHero>
