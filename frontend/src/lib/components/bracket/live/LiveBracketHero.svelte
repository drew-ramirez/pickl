<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	type Tab = { id: 'simulator' | 'live'; label: string; badge?: string };

	export let tabs: Tab[];
	export let activeTab: Tab['id'];
	export let onSetTab: (tab: Tab['id']) => void;
	export let collectionName: string;
	export let isCollectionAdmin = false;
	export let showTournamentSelect = false;
	export let tournaments: Array<{ tournamentId: string; name: string }> = [];
	export let currentTournamentId: string | null = null;
	export let onTournamentChange: (event: Event) => void = () => {};

	const dispatch = createEventDispatcher<{ configure: void }>();
	const emitConfigure = () => dispatch('configure');
</script>

<div
	class="relative overflow-hidden rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-6 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
>
	<div class="absolute inset-x-0 top-0 h-34 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_70%)]"></div>

	<div class="relative z-10 flex flex-col gap-6">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="space-y-3">
				<p class="text-xs font-semibold tracking-[0.45em] text-pink-300/70 uppercase">
					Tournament Control
				</p>
				<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
					{collectionName} Bracket Lab
				</h1>
				<p class="max-w-2xl text-sm text-slate-300">
					Simulate brackets or manage live tournament brackets.
				</p>
			</div>

			{#if isCollectionAdmin}
				<span
					class="inline-flex items-center gap-2 rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]"
				>
					<span class="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>
					Admin Mode
				</span>
			{/if}
		</div>

		<div class="flex flex-wrap items-center justify-between gap-4">
			<div class="flex items-center gap-2">
				{#each tabs as tab}
					<button
						type="button"
						class={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
							activeTab === tab.id
								? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]'
								: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
						}`}
						on:click={() => onSetTab(tab.id)}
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
					<label class="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
						<span>Select</span>
						<select
							class="rounded-full border border-slate-800 bg-slate-900/70 px-4 py-1.5 text-xs font-semibold text-slate-200 focus:border-pink-500/60 focus:outline-none"
							on:change={onTournamentChange}
							value={currentTournamentId ?? ''}
						>
							<option value="">Tournament…</option>
							{#each tournaments as tournament}
								<option value={tournament.tournamentId}>{tournament.name}</option>
							{/each}
						</select>
					</label>

					{#if isCollectionAdmin}
						<button
							type="button"
							class="inline-flex items-center rounded-full border border-slate-800 bg-slate-900/60 p-2 text-slate-300 hover:border-pink-500/50 hover:text-pink-200"
							on:click={emitConfigure}
							aria-label="Configure first round"
						>
							<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="h-4 w-4" fill="currentColor" aria-hidden="true">
								<path d="M90,55L90,45L79.63,43.139L75.803,33.9L81.82,25.251L74.749,18.18L66.1,24.197L56.861,20.37L55,10L45,10L43.139,20.37L33.9,24.197L25.251,18.18L18.18,25.251L24.197,33.9L20.37,43.139L10,45L10,55L20.37,56.861L24.197,66.1L18.18,74.749L25.251,81.82L33.9,75.803L43.139,79.63L45,90L55,90L56.861,79.63L66.1,75.803L74.749,81.82L81.82,74.749L75.803,66.1L79.63,56.861L90,55ZM50,70C38.954,70,30,61.046,30,50C30,38.954,38.954,30,50,30S70,38.954,70,50C70,61.046,61.046,70,50,70Z" />
							</svg>
						</button>
					{/if}
				</div>
			{/if}
		</div>
	</div>

	<div class="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
</div>
