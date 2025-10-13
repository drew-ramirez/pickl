<script lang="ts">
	import type { Player } from '$lib/types/player';
	import AvailabilityChip from './AvailabilityChip.svelte';
	import { draggingPlayer } from '$lib/stores/dnd';

export let player: Player;
export let readOnly = false;

	const onDragStart = (e: DragEvent) => {
		if (readOnly) {
			e.preventDefault();
			return;
		}
		// drop targets read a identifier
		e.dataTransfer?.setData('text/plain', player.riotId);
		// set the full player in drop zone when we add one
		draggingPlayer.set(player);
	};

	const onDragEnd = () => {
		if (readOnly) return;
		// always clear dragging state when the drag gesture finishes
		draggingPlayer.set(null);
	};
</script>

<article
	class={`flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-4 transition ${
		readOnly
			? 'cursor-default opacity-80'
			: 'cursor-grab hover:border-pink-500/60 hover:bg-slate-900 active:cursor-grabbing'
	}`}
	draggable={!readOnly}
	on:dragstart={onDragStart}
	on:dragend={onDragEnd}
>
	<header class="flex items-center justify-between">
		<h3 class="text-base font-semibold text-slate-100">{player.twitchUsername}</h3>
		<span class="text-xs text-slate-400">{player.playerType}</span>
	</header>

	<p class="text-xs text-slate-400">{player.riotId}</p>

	<div class="mt-2 flex flex-wrap gap-2 text-xs text-slate-300">
		<span class="rounded-md border border-slate-700 px-2 py-0.5">
			Primary {player.primaryRole}
		</span>

		{#if player.secondaryRole !== 'N/A'}
			<span class="rounded-md border border-slate-700 px-2 py-0.5">
				Secondary {player.secondaryRole}
			</span>
		{/if}

		<span class="rounded-md border border-slate-700 px-2 py-0.5">Peak {player.peakRank}</span>
		<span class="rounded-md border border-slate-700 px-2 py-0.5">Last {player.lastRank}</span>

		<AvailabilityChip available={player.availableDuringSchedule} />

		{#if player.wantsCaptain}
			<span class="rounded-md border border-pink-500/60 bg-pink-500/10 px-2 py-0.5 text-pink-200">
				Captain Interested
			</span>
		{/if}
	</div>

	{#if player.notes}
		<p class="mt-2 text-xs text-slate-400">{player.notes}</p>
	{/if}
</article>
