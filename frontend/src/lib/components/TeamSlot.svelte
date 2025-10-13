<script lang="ts">
	import type { Player, Role } from '$lib/types/player';
	import { draggingPlayer } from '$lib/stores/dnd';

export let role: Role;
export let player: Player | null = null;
export let onDropPlayer: (p: Player) => void;
export let onClear: () => void;
export let readOnly = false;

	let current: Player | null = null;
	$: current = $draggingPlayer as Player | null;

	const handleDragOver = (e: DragEvent) => {
		if (readOnly) return;
		e.preventDefault();
	};

	const handleDrop = (e: DragEvent) => {
		e.preventDefault();
		if (readOnly) return;
		if (current && player?.riotId !== current.riotId) onDropPlayer(current);
	};

</script>

<div
	class="group relative rounded-lg border border-slate-800 bg-slate-950/60 p-4 transition hover:border-pink-500/50"
	role="gridcell"
	tabindex="0"
	aria-label={`Drop zone for ${role}`}
	on:dragover={handleDragOver}
	on:drop={handleDrop}
>
	<div class="flex items-center justify-between">
		<span class="text-sm font-semibold uppercase tracking-wide text-slate-400">{role}</span>
		{#if player}
			<button
				class="rounded-md border border-slate-700 px-2 py-0.5 text-xs text-slate-300 transition hover:border-red-500 hover:text-red-300 disabled:opacity-50 disabled:hover:border-slate-700 disabled:hover:text-slate-300"
				disabled={readOnly}
				on:click={onClear}
			>
				Clear
			</button>
		{/if}
	</div>

	{#if player}
		<div class="mt-3 rounded-lg border border-slate-700 bg-slate-900/70 p-3 text-sm">
			<p class="font-semibold text-slate-100">{player.twitchUsername}</p>
			<p class="text-xs text-slate-400">{player.riotId}</p>
			<div class="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-300">
				<span class="rounded border border-slate-700 px-2 py-0.5">Peak {player.peakRank}</span>
				<span class="rounded border border-slate-700 px-2 py-0.5">Last {player.lastRank}</span>
				{#if player.secondaryRole && player.secondaryRole !== 'N/A'}
					<span class="rounded border border-slate-700 px-2 py-0.5">
						Secondary {player.secondaryRole}
					</span>
				{/if}
			</div>
		</div>
	{:else}
		<div class={`mt-3 flex h-20 items-center justify-center rounded-lg border border-dashed border-slate-700 text-xs text-slate-500 transition ${
			readOnly ? 'opacity-70' : 'group-hover:border-pink-500/60 group-hover:text-pink-200'
		}`}>
			Drop player here
		</div>
	{/if}
</div>
