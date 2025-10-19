<script lang="ts">
	import type { Player } from '$lib/types/player';
	import { draggingPlayer } from '$lib/stores/dnd';

export let player: Player;
export let readOnly = false;

	const tierStyles: Record<string, string> = {
		iron: 'border-slate-800 bg-slate-900/70 text-slate-300',
		bronze: 'border-amber-700/50 bg-amber-500/10 text-amber-100',
		silver: 'border-slate-500/60 bg-slate-400/20 text-slate-100',
		gold: 'border-yellow-500/50 bg-yellow-500/15 text-yellow-100',
		platinum: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100',
		diamond: 'border-sky-500/60 bg-sky-500/10 text-sky-100',
		master: 'border-purple-500/60 bg-purple-500/15 text-purple-100',
		grandmaster: 'border-rose-500/60 bg-rose-500/10 text-rose-100',
		challenger: 'border-blue-400/80 bg-blue-400/15 text-blue-50',
		unranked: 'border-slate-700 bg-slate-900/70 text-slate-300'
	};

	const deriveRankTier = (rank: string) => {
		if (!rank) return 'unranked';
		const match = rank.trim().toLowerCase().split(' ')[0];
		return tierStyles[match] ? match : 'unranked';
	};

	const getBadgeClass = (rank: string) => `rounded-full border font-medium ${tierStyles[
		deriveRankTier(rank)
	]}`;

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
	class={`flex flex-col gap-2 rounded-2xl border border-slate-900/60 bg-slate-900/40 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),_0_18px_45px_rgba(15,23,42,0.35)] transition ${
		readOnly
			? 'cursor-default opacity-80'
			: 'cursor-grab hover:border-pink-500/50 hover:bg-slate-900/60 active:cursor-grabbing'
	}`}
	draggable={!readOnly}
	on:dragstart={onDragStart}
	on:dragend={onDragEnd}
>
	<header class="flex items-start justify-between gap-2">
		<div class="space-y-1">
			<h3 class="text-sm font-semibold text-slate-100">{player.twitchUsername}</h3>
			<p class="text-[10px] text-slate-500">{player.riotId}</p>
		</div>
		<div class="flex flex-col items-end gap-2">
			<span class={`${getBadgeClass(player.lastRank)} px-2.5 py-0.5 text-[10px]`}>
				Current {player.lastRank || 'Unranked'}
			</span>
			<span class={`${getBadgeClass(player.peakRank)} px-2.5 py-0.5 text-[10px]`}>
				Peak {player.peakRank || 'Unranked'}
			</span>
		</div>
	</header>

	<div class="flex flex-wrap gap-1.5 text-[10px] text-slate-300">
		<span class="rounded-full border border-slate-800/80 bg-slate-950/50 px-2 py-1">
			Primary / {player.primaryRole}
		</span>
		{#if player.secondaryRole !== 'N/A'}
			<span class="rounded-full border border-slate-800/80 bg-slate-950/50 px-2 py-1">
				Secondary / {player.secondaryRole}
			</span>
		{/if}

		{#if player.wantsCaptain}
			<span class="rounded-full border border-pink-500/40 bg-pink-500/10 px-2 py-1 text-pink-200">
				Captain Interested
			</span>
		{/if}
	</div>

	{#if player.notes}
		<p class="text-[11px] text-slate-400 leading-snug">{player.notes}</p>
	{/if}
</article>
