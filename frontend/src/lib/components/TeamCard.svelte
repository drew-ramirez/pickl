<script lang="ts">
	import type { Player, Role } from '$lib/types/player';
	import type { Team } from '$lib/utils/teams';
	import { coreRoles } from '$lib/utils/teams';
	import TeamSlot from './TeamSlot.svelte';

	export let team: Team;
	export let assign: (role: Role, player: Player | null) => void;
	export let readOnly = false;
</script>

<div
	class="rounded-2xl border border-slate-900/60 bg-slate-900/30 px-4 pt-3 pb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),_0_14px_35px_rgba(15,23,42,0.3)]"
>
	<header class="flex items-center justify-between border-b border-slate-800/70 pb-3">
		<h2 class="text-base font-semibold text-slate-100">{team.name}</h2>
	</header>

	<div class="mt-4 grid gap-2 sm:grid-cols-2">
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
