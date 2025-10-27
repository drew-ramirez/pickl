<script lang="ts">
	import { onMount } from 'svelte';
	import PlayerCard from '$lib/components/PlayerCard.svelte';
	import TeamCard from '$lib/components/TeamCard.svelte';
	import { createShareController } from '$lib/controllers/share-controller';
	import type { PlayerType, Role } from '$lib/types/player';

	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: Array<{
			tournamentId: string;
			name: string;
			stages: Array<{ stageId: string; name: string; format?: string }>;
		}>;
		viewer?: { isCollectionAdmin?: boolean };
	};

	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	const share = createShareController({
		collectionId: data.collection.collectionId,
		isAdmin: isCollectionAdmin
	});

	const {
		teams,
		filteredPlayers,
		settings,
		mode,
		resetTeams,
		assignToSlot,
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		start
	} = share;

	onMount(start);

	const handleSearchInput = (event: Event) => {
		setSearchTerm((event.target as HTMLInputElement).value);
	};

	const handleRoleChange = (event: Event) => {
		setRoleFilter((event.target as HTMLSelectElement).value as Role | 'All');
	};

	const handleTypeChange = (event: Event) => {
		setTypeFilter((event.target as HTMLSelectElement).value as PlayerType | 'All');
	};
</script>

<section class="mx-auto max-w-[1480px] space-y-10 px-6 py-12">
	<header
		class="rounded-3xl border border-slate-900/60 bg-slate-900/30 px-6 py-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),_0_24px_60px_rgba(15,23,42,0.45)]"
	>
		<div class="space-y-3">
			<p class="text-xs font-semibold tracking-[0.5em] text-slate-500 uppercase">
				Tournament Draft Board
			</p>
				<div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
					<div class="space-y-1.5">
						<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
							{data.collection.name} Draft Board
						</h1>
						<p class="text-sm text-slate-400">
							Drag players into roster slots and refine via filters
						</p>
					</div>
					{#if isCollectionAdmin}
						<div class="flex flex-wrap items-center gap-2">
							<span
								class={`rounded-full border px-3 py-1 text-xs font-semibold tracking-[0.3em] uppercase ${
									$mode === 'admin'
										? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
										: 'border-slate-700/80 bg-slate-800/60 text-slate-300'
								}`}
							>
								{$mode === 'admin' ? 'Admin' : 'Viewer'} Mode
							</span>
						</div>
					{/if}
				</div>
			</div>
	</header>

	<form
		class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-900/60 bg-slate-950/35 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
	>
		<div class="flex flex-1 flex-wrap items-center gap-3">
			<label
				class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
			>
				Search
				<input
					class="mt-1 w-40 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm font-normal text-slate-100 placeholder:text-slate-600 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
					type="search"
					placeholder="Twitch or Riot ID"
					value={$settings.searchTerm}
					on:input={handleSearchInput}
				/>
			</label>
			<label
				class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
			>
				Primary Role
				<select
					class="mt-1 w-36 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm font-normal text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
					value={$settings.roleFilter}
					on:change={handleRoleChange}
				>
					<option value="All">All Roles</option>
					<option value="Top">Top</option>
					<option value="Jungle">Jungle</option>
					<option value="Middle">Middle</option>
					<option value="Bot">Bot</option>
					<option value="Support">Support</option>
				</select>
			</label>
			<label
				class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
			>
				Player Type
				<select
					class="mt-1 w-40 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm font-normal text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
					value={$settings.typeFilter}
					on:change={handleTypeChange}
				>
					<option value="All">All Players</option>
					<option value="Primary Player">Primary Players</option>
					<option value="Substitute Player">Substitutes</option>
				</select>
			</label>
		</div>
		<button
			type="button"
			class="w-full rounded-md border border-slate-700/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40 sm:ml-auto sm:w-auto"
			disabled={$mode !== 'admin'}
			on:click={resetTeams}
		>
			Reset Draft
		</button>
	</form>

	<div class="grid gap-6 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)]">
		<section
			class="space-y-4 rounded-3xl border border-slate-900/50 bg-slate-900/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),_0_18px_45px_rgba(15,23,42,0.35)]"
		>
			<header class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<h3 class="text-sm font-semibold tracking-[0.3em] text-slate-500 uppercase">Player Pool</h3>
				<div class="flex flex-wrap items-center gap-2">
					<span
						class="rounded-full border border-slate-800/70 bg-slate-900/60 px-3 py-1 text-xs font-semibold text-slate-200"
					>
						{$teams.length} Teams
					</span>
					<span
						class="rounded-full border border-pink-500/40 bg-pink-500/10 px-3 py-1 text-xs font-semibold text-pink-200"
					>
						{$filteredPlayers.length} Players
					</span>
				</div>
			</header>
			<div class="grid gap-3">
				{#if $filteredPlayers.length === 0}
					<p
						class="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-400"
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

		<section
			class="rounded-3xl border border-slate-900/40 bg-slate-900/20 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),_0_18px_45px_rgba(15,23,42,0.35)]"
		>
			<header class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="text-lg font-semibold text-slate-100">Team Rosters</h2>
					<p class="text-sm text-slate-500">Drag a player tile onto a slot to assemble lineups.</p>
				</div>
			</header>

			<div class="mt-6 grid gap-3 md:grid-cols-2">
				{#each $teams as team, index}
					<TeamCard
						{team}
						readOnly={$mode !== 'admin'}
						assign={(role, player) => assignToSlot(index, role, player)}
					/>
				{/each}
			</div>
		</section>
	</div>
</section>
