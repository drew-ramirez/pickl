<script lang="ts">
	import { onMount } from 'svelte';
	import PlayerCard from '$lib/components/PlayerCard.svelte';
	import TeamCard from '$lib/components/TeamCard.svelte';
	import Filters from '$lib/components/Filters.svelte';
	import ExportModal from '$lib/components/ExportModal.svelte';
	import { createShareController } from '$lib/controllers/share-controller';

	const share = createShareController();

	const {
		teams,
		filteredPlayers,
		settings,
		mode,
		viewerUrl,
		adminUrl,
		sharePayload,
		exportJson,
		resetTeams,
		assignToSlot,
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		start
	} = share;

	onMount(start);
</script>

<section class="mx-auto mt-8 grid max-w-6xl grid-cols-1 gap-6 px-6 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
	<div class="space-y-6">
		<header class="rounded-xl border border-slate-900/70 bg-slate-900/60 px-5 py-6 shadow-[0_10px_40px_rgba(15,23,42,0.35)]">
			<div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
				<div>
					<h1 class="text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
						Tournament Draft Board
					</h1>
					<p class="mt-1 text-sm text-slate-400">
						Drag players from the left into the roster slots. Export links persist the current draft.
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<span
						class={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
							$mode === 'admin'
								? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-200'
								: 'border-slate-700 bg-slate-800/80 text-slate-300'
						}`}
					>
						{$mode === 'admin' ? 'Admin mode' : 'Viewer mode'}
					</span>
					<button
						class="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin'}
						on:click={resetTeams}
					>
						Reset Draft
					</button>
					<button
						class="rounded-md bg-pink-500 px-4 py-2 text-sm font-semibold text-pink-50 shadow-[0_10px_30px_rgba(236,72,153,0.35)] transition hover:bg-pink-400"
						on:click={() =>
							(document.getElementById('export-modal') as HTMLDialogElement).showModal()}
					>
						Export Teams
					</button>
				</div>
			</div>
		</header>

		<section class="space-y-6 rounded-xl border border-slate-900/70 bg-slate-900/40 px-5 py-6">
			<h2 class="text-lg font-semibold text-slate-200">Available Players</h2>
			<Filters
				searchTerm={$settings.searchTerm}
				roleFilter={$settings.roleFilter}
				typeFilter={$settings.typeFilter}
				availabilityFilter="All"
				on:searchTermChange={(event) => setSearchTerm(event.detail)}
				on:roleFilterChange={(event) => setRoleFilter(event.detail)}
				on:typeFilterChange={(event) => setTypeFilter(event.detail)}
			/>
			<div class="grid gap-3 md:grid-cols-1">
				{#if $filteredPlayers.length === 0}
					<p class="rounded-lg border border-dashed border-slate-700 bg-slate-900/30 px-4 py-6 text-center text-sm text-slate-400">
						No players match the current filters.
					</p>
				{:else}
					{#each $filteredPlayers as player}
						<PlayerCard {player} readOnly={$mode !== 'admin'} />
					{/each}
				{/if}
			</div>
		</section>
	</div>

	<section class="space-y-6 rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6">
		{#each $teams as team, index}
			<TeamCard
				{team}
				readOnly={$mode !== 'admin'}
				assign={(role, player) => assignToSlot(index, role, player)}
			/>
		{/each}
	</section>
</section>

<ExportModal
	id="export-modal"
	content={$exportJson}
	viewerUrl={$viewerUrl}
	adminUrl={$mode === 'admin' ? $adminUrl : null}
	shareCode={$sharePayload}
	canEdit={$mode === 'admin'}
/>
