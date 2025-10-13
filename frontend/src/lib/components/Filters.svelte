<script lang="ts">
  import type { Role, PlayerType } from '$lib/types/player';
  import { coreRoles } from '$lib/utils/teams';

  export let searchTerm = '';
  export let roleFilter: Role | 'All' = 'All';
  export let typeFilter: PlayerType | 'All' = 'All';
  export let availabilityFilter: 'All' | 'Available' | 'Unavailable' = 'All';
</script>

<div class="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
  <h2 class="text-lg font-semibold text-slate-200">Filters</h2>
  <div class="mt-4 grid gap-4 md:grid-cols-2">
    <label class="flex flex-col gap-1 text-sm">
      <span class="text-slate-400">Search</span>
      <input class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2"
             type="search" placeholder="Twitch or Riot ID" bind:value={searchTerm} />
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="text-slate-400">Primary Role</span>
      <select class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2" bind:value={roleFilter}>
        <option value="All">All Roles</option>
        {#each coreRoles as r}<option value={r}>{r}</option>{/each}
      </select>
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="text-slate-400">Player Type</span>
      <select class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2" bind:value={typeFilter}>
        <option value="All">All Players</option>
        <option value="Primary Player">Primary Players</option>
        <option value="Substitute Player">Substitutes</option>
      </select>
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="text-slate-400">Schedule Availability</span>
      <select class="rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2" bind:value={availabilityFilter}>
        <option value="All">All</option>
        <option value="Available">Available</option>
        <option value="Unavailable">Unavailable</option>
      </select>
    </label>
  </div>
</div>
