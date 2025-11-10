<script lang="ts">
	import { createEventDispatcher, onMount } from 'svelte';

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

	let dropdownOpen = false;
	const defaultTournamentLabel = 'Tournament';

	$: currentLabel =
		currentTournamentId && tournaments.length
			? (tournaments.find((t) => t.tournamentId === currentTournamentId)?.name ??
				defaultTournamentLabel)
			: defaultTournamentLabel;

	function openDropdown() {
		dropdownOpen = true;
	}

	function closeDropdown() {
		dropdownOpen = false;
	}

	function toggleDropdown() {
		dropdownOpen ? closeDropdown() : openDropdown();
	}

	function selectTournament(tournamentId: string) {
		onTournamentChange({ target: { value: tournamentId } } as unknown as Event);
		closeDropdown();
	}

	onMount(() => {
		function handlePointerDown(event: PointerEvent) {
			const target = event.target as HTMLElement | null;
			if (!target?.closest('[data-popover="live-tournament"]')) {
				closeDropdown();
			}
		}
		document.addEventListener('pointerdown', handlePointerDown);
		return () => document.removeEventListener('pointerdown', handlePointerDown);
	});
</script>

<div
	class="relative z-[60] overflow-visible rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-6 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
>
	<div
		class="h-34 absolute inset-x-0 top-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_70%)]"
	></div>

	<div class="relative z-10 flex flex-col gap-6">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="flex items-start gap-4">
				{#if featuredIconUrl}
					<img
						src={featuredIconUrl}
						alt={`${collectionName} badge`}
						class="h-16 w-16 rounded-2xl border border-white/15 bg-slate-900/60 object-cover shadow-[0_12px_30px_rgba(8,15,33,0.45)]"
						loading="lazy"
						decoding="async"
					/>
				{/if}
				<div class="space-y-3">
					<p class="text-xs font-semibold uppercase tracking-[0.45em] text-pink-300/70">
						Tournament Control
					</p>
					<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
						{collectionName} Bracket Lab
					</h1>
					<p class="max-w-2xl text-sm text-slate-300">
						Simulate brackets or manage live tournament brackets.
					</p>
				</div>
			</div>

			{#if isCollectionAdmin}
				<span
					class="inline-flex items-center gap-2 rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]"
				>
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
									class="rounded-full border border-pink-500/60 bg-pink-500/20 px-2 py-[1px] text-[10px] font-semibold uppercase tracking-[0.25em] text-pink-200"
								>
									{tab.badge}
								</span>
							{/if}
						</button>
					{/each}
			</div>

			{#if showTournamentSelect && tournaments.length}
				<div class="flex items-center gap-2">
					<div class="flex items-center gap-2" data-popover="live-tournament">
						<!-- scope the uppercase + tracking to the label only -->
						<span class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
							Select
						</span>

						<div class="relative">
							<button
								type="button"
								class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.08]
                 px-3 py-1.5 text-sm font-semibold normal-case tracking-normal text-slate-100
                 backdrop-blur hover:border-white/20 focus:border-pink-400/60 focus:outline-none
                 supports-[backdrop-filter]:bg-white/[0.12]"
								on:click={toggleDropdown}
							>
								{currentLabel}
								<span class="-mr-1 text-slate-400">▾</span>
							</button>

							{#if dropdownOpen}
								<div
									class="ring-white/8 absolute right-0 z-[2000] mt-1 w-60 overflow-hidden rounded-xl border
                   border-white/10 bg-slate-950/95 text-sm normal-case leading-5
                   tracking-normal
                   shadow-[0_24px_96px_rgba(0,0,0,0.6)] ring-1 backdrop-blur supports-[backdrop-filter]:bg-slate-950/75"
								>
									<div
										class="px-3 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400/85"
									>
										Tournament
									</div>

									<button
										type="button"
										class="block w-full px-3 py-2 text-left text-sm text-slate-200 hover:bg-white/[0.06]"
										on:click={() => selectTournament('')}
									>
										Tournament
									</button>

									{#each tournaments as tournament}
										<button
											type="button"
											class="block w-full px-3 py-2 text-left text-sm text-slate-200 hover:bg-white/[0.06]"
											on:click={() => selectTournament(tournament.tournamentId)}
										>
											{tournament.name}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					</div>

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
								class="h-4 w-4"
								fill="currentColor"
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
	</div>

	<div
		class="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"
	></div>
</div>
