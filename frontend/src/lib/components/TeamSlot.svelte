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
	class="group surface-card relative p-3 transition hover:border-[var(--color-accent)]"
	role="gridcell"
	tabindex="0"
	aria-label={`Drop zone for ${role}`}
	ondragover={handleDragOver}
	ondrop={handleDrop}
>
	<div class="flex items-center justify-between">
		<span class="text-xs font-semibold text-[var(--color-accent)]">{role}</span>
		{#if player}
			<button
				class="rounded-md border border-black/50 bg-black/40 px-2 py-0.5 text-[11px] text-white/60 transition hover:border-[var(--status-danger-border)] hover:text-[var(--status-danger-text)] disabled:opacity-50"
				disabled={readOnly}
				onclick={onClear}
			>
				Clear
			</button>
		{/if}
	</div>

	{#if player}
		<div class="mt-2 rounded-lg border border-[rgba(185,185,185,0.2)] bg-black/30 p-3 text-sm">
			<p class="text-sm font-semibold text-white">{player.twitchUsername}</p>
			<p class="text-[11px] text-white/55">{player.riotId}</p>
			<div class="mt-2 flex flex-wrap gap-1.5 text-[10px] text-white/62">
				<span
					class="rounded-md border border-[rgba(255,224,146,0.35)] bg-[rgba(255,224,146,0.08)] px-2 py-0.5 text-[var(--color-warning)]"
				>
					Peak {player.peakRank}
				</span>
				<span
					class="rounded-md border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] px-2 py-0.5 text-white"
				>
					Last {player.lastRank}
				</span>
				{#if player.secondaryRole && player.secondaryRole !== 'N/A'}
					<span class="rounded-md border border-[var(--border-default)] bg-black/30 px-2 py-0.5">
						Secondary / {player.secondaryRole}
					</span>
				{/if}
			</div>
		</div>
	{:else}
		<div
			class={`mt-3 flex h-14 items-center justify-center rounded-lg border border-dashed border-[rgba(205,211,248,0.22)] bg-black/30 text-[11px] text-white/55 transition ${
				readOnly ? 'opacity-70' : 'group-hover:border-[var(--color-accent)] group-hover:text-white'
			}`}
		>
			Drop player here
		</div>
	{/if}
</div>
