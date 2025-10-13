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

<div class="min-h-screen bg-slate-950 text-slate-100">
	<header class="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
		<div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
			<div>
				<h1 class="text-2xl font-semibold tracking-tight md:text-3xl">Tournament Draft Board</h1>
				<p class="text-sm text-slate-400">
					Drag players from the left into team role slots on the right.
				</p>
			</div>
			<div class="flex items-center gap-3">
				<span
					class={`rounded-full border px-3 py-1 text-xs font-semibold ${
						$mode === 'admin'
							? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-200'
							: 'border-slate-700 bg-slate-800/80 text-slate-300'
					}`}
				>
					{$mode === 'admin' ? 'Admin mode' : 'Viewer mode'}
				</span>
				<button
					class="rounded-md border border-pink-500/50 px-4 py-2 text-sm font-medium text-pink-200 transition hover:bg-pink-500/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
					disabled={$mode !== 'admin'}
					on:click={resetTeams}
				>
					Reset Draft
				</button>
				<button
					class="rounded-md bg-pink-500 px-4 py-2 text-sm font-semibold text-pink-50 hover:bg-pink-400"
					on:click={() =>
						(document.getElementById('export-modal') as HTMLDialogElement).showModal()}
				>
					Export Teams
				</button>
			</div>
		</div>
	</header>

	<!-- Players Sections -->
	<main
		class="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]"
	>
		<section class="space-y-6">
			<h2 class="text-lg font-semibold text-slate-200">Available Players</h2>

			<!-- Filters Section -->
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
					<p
						class="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-4 py-6 text-center text-sm text-slate-400"
					>
						No players match the current filters.
					</p>
				{:else}
					{#each $filteredPlayers as player}
						<PlayerCard {player} readOnly={$mode !== 'admin'} />
					{/each}
				{/if}
			</div>
		</section>

		<!-- Teams Sections -->
		<section class="space-y-6">
			{#each $teams as team, index}
				<TeamCard
					{team}
					readOnly={$mode !== 'admin'}
					assign={(role, player) => assignToSlot(index, role, player)}
				/>
			{/each}
		</section>
	</main>
</div>

<ExportModal
	id="export-modal"
	content={$exportJson}
	viewerUrl={$viewerUrl}
	adminUrl={$mode === 'admin' ? $adminUrl : null}
	shareCode={$sharePayload}
	canEdit={$mode === 'admin'}
/>
