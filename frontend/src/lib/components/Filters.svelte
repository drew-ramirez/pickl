<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { Role, PlayerType } from '$lib/types/player';
	import { coreRoles } from '$lib/utils/teams';

	export let searchTerm = '';
	export let roleFilter: Role | 'All' = 'All';
	export let typeFilter: PlayerType | 'All' = 'All';
	export let availabilityFilter: 'All' | 'Available' | 'Unavailable' = 'All';
	export let showAvailability = true;

	const dispatch = createEventDispatcher<{
		searchTermChange: string;
		roleFilterChange: Role | 'All';
		typeFilterChange: PlayerType | 'All';
		availabilityFilterChange: 'All' | 'Available' | 'Unavailable';
	}>();

	let localSearchTerm = searchTerm;
	let localRoleFilter: Role | 'All' = roleFilter;
	let localTypeFilter: PlayerType | 'All' = typeFilter;
	let localAvailability: 'All' | 'Available' | 'Unavailable' = availabilityFilter;

	$: if (searchTerm !== localSearchTerm) {
		localSearchTerm = searchTerm;
	}

	$: if (roleFilter !== localRoleFilter) {
		localRoleFilter = roleFilter;
	}

	$: if (typeFilter !== localTypeFilter) {
		localTypeFilter = typeFilter;
	}

	$: if (availabilityFilter !== localAvailability) {
		localAvailability = availabilityFilter;
	}

	const handleSearchInput = (event: Event) => {
		const value = (event.target as HTMLInputElement).value;
		localSearchTerm = value;
		dispatch('searchTermChange', value);
	};

	const handleRoleChange = (event: Event) => {
		const value = (event.target as HTMLSelectElement).value as Role | 'All';
		localRoleFilter = value;
		dispatch('roleFilterChange', value);
	};

	const handleTypeChange = (event: Event) => {
		const value = (event.target as HTMLSelectElement).value as PlayerType | 'All';
		localTypeFilter = value;
		dispatch('typeFilterChange', value);
	};

	const handleAvailabilityChange = (event: Event) => {
		const value = (event.target as HTMLSelectElement).value as 'All' | 'Available' | 'Unavailable';
		localAvailability = value;
		dispatch('availabilityFilterChange', value);
	};
</script>

<div class="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
	<h2 class="text-lg font-semibold text-slate-200">Filters</h2>
	<div class="mt-4 grid gap-4 md:grid-cols-2">
		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-400">Search</span>
			<input
				class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2"
				type="search"
				placeholder="Twitch or Riot ID"
				value={localSearchTerm}
				on:input={handleSearchInput}
			/>
		</label>

		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-400">Primary Role</span>
			<select
				class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2"
				value={localRoleFilter}
				on:change={handleRoleChange}
			>
				<option value="All">All Roles</option>
				{#each coreRoles as r}<option value={r}>{r}</option>{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1 text-sm">
			<span class="text-slate-400">Player Type</span>
			<select
				class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2"
				value={localTypeFilter}
				on:change={handleTypeChange}
			>
				<option value="All">All Players</option>
				<option value="Primary Player">Primary Players</option>
				<option value="Substitute Player">Substitutes</option>
			</select>
		</label>

		{#if showAvailability}
			<label class="flex flex-col gap-1 text-sm">
				<span class="text-slate-400">Schedule Availability</span>
				<select
					class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2"
					value={localAvailability}
					on:change={handleAvailabilityChange}
				>
					<option value="All">All</option>
					<option value="Available">Available</option>
					<option value="Unavailable">Unavailable</option>
				</select>
			</label>
		{/if}
	</div>
</div>
