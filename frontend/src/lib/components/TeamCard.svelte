<script lang="ts">
  import type { Player, Role } from '$lib/types/player';
  import type { Team } from '$lib/utils/teams';
  import { coreRoles } from '$lib/utils/teams';
  import TeamSlot from './TeamSlot.svelte';

export let team: Team;
export let assign: (role: Role, player: Player | null) => void;
export let readOnly = false;
</script>

<div class="rounded-xl border border-slate-800 bg-slate-900/60">
  <header class="border-b border-slate-800 px-5 py-4">
    <h2 class="text-lg font-semibold text-slate-100">{team.name}</h2>
  </header>

  <div class="grid gap-3 px-5 py-5 md:grid-cols-2">
    {#each coreRoles as role}
      <TeamSlot
        {role}
        {readOnly}
        player={team.slots[role]}
        onDropPlayer={(p) => assign(role, p)}
        onClear={() => assign(role, null)}
      />
    {/each}
  </div>
</div>
