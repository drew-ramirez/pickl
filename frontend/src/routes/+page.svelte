<script lang="ts">
	import { players } from '$lib/data/players';
	import PlayerCard from '$lib/components/PlayerCard.svelte';
	import TeamCard from '$lib/components/TeamCard.svelte';
	import Filters from '$lib/components/Filters.svelte';

	import type { Player, Role, PlayerType } from '$lib/types/player';
	import { coreRoles, initialTeams, type Team } from '$lib/utils/teams';

	import ExportModal from '$lib/components/ExportModal.svelte';
	import { rosterExport } from '$lib/utils/teams';

	const resetDraft = () => (teams = initialTeams());

	let teams: Team[] = initialTeams();

	// filter state
	let searchTerm = '';
	let roleFilter: Role | 'All' = 'All';
	let typeFilter: PlayerType | 'All' = 'All';

	// assingees
	$: assignedIds = new Set(
		teams.flatMap((t) =>
			coreRoles.map((r) => t.slots[r]?.riotId).filter((id): id is string => Boolean(id))
		)
	);

	// filtered players
	$: filteredPlayers = players
		.filter((p) => !assignedIds.has(p.riotId))
		.filter((p) =>
			[p.twitchUsername, p.riotId].join(' ').toLowerCase().includes(searchTerm.toLowerCase())
		)
		.filter((p) => (roleFilter === 'All' ? true : p.primaryRole === roleFilter))
		.filter((p) => (typeFilter === 'All' ? true : p.playerType === typeFilter));

	// remove a player from anywhere they might already be assigned
	const releasePlayer = (riotId: string) => {
		for (const t of teams) {
			for (const r of coreRoles) {
				if (t.slots[r]?.riotId === riotId) t.slots[r] = null;
			}
		}
	};

	// assia/clear a player on a team/role
	const assignPlayerToSlot = (teamIndex: number, role: Role, player: Player | null) => {
		const team = teams[teamIndex];
		if (!team) return;

		if (player) {
			releasePlayer(player.riotId);
			team.slots[role] = player;
		} else {
			team.slots[role] = null;
		}

		// trigger
		teams = [...teams];
	};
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
			<div class="flex gap-3">
				<button
					class="rounded-md border border-pink-500/50 px-4 py-2 text-sm font-medium text-pink-200 hover:bg-pink-500/10"
					on:click={resetDraft}>Reset Draft</button
				>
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
	<main class="mx-auto max-w-6xl grid grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]">
		<section class="space-y-6">
			<h2 class="text-lg font-semibold text-slate-200">Available Players</h2>

			<!-- Filters Section -->
			<Filters bind:searchTerm bind:roleFilter bind:typeFilter />

			<div class="grid gap-3 md:grid-cols-1">
				{#if filteredPlayers.length === 0}
					<p
						class="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 px-4 py-6 text-center text-sm text-slate-400"
					>
						No players match the current filters.
					</p>
				{:else}
					{#each filteredPlayers as player}
						<PlayerCard {player} />
					{/each}
				{/if}
			</div>
		</section>

		<!-- Teams Sections -->
		<section class="space-y-6">
			{#each teams as team, index}
				<TeamCard {team} assign={(role, p) => assignPlayerToSlot(index, role, p)} />
			{/each}
		</section>
	</main>
</div>
