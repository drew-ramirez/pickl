<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	// local type only (no export)
	type Participant = {
		side: 'a' | 'b';
		id: string | null;
		name: string;
		ready: boolean;
	};

	// props
	export let match: {
		matchId: string;
		label?: string;
		bo: number;
		// only winner, no scores
		result?: { winner?: 'a' | 'b' };
	};

	export let participants: Participant[] = [];
	export let selectedTeamId: string | null = null;
	export let locked = false;

	const dispatch = createEventDispatcher<{
		pick: { matchId: string; teamId: string | null };
	}>();

	function isSelected(id: string | null) {
		return selectedTeamId === id;
	}

	function handlePick(p: Participant) {
		if (locked || !p.ready) return;
		dispatch('pick', { matchId: match.matchId, teamId: p.id });
	}

	function rowClass(p: Participant) {
		const base =
			'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition';
		const disabled = !p.ready || locked;
		const winnerSide = match.result?.winner;
		const isThisSideWinner = winnerSide === p.side;
		const isPicked = isSelected(p.id);

		if (disabled) {
			return base + ' border border-white/10 bg-white/0 text-white/45 cursor-default';
		}

		if (isPicked) {
			const pickedBase = base + ' border border-amber-300 bg-amber-500/15 text-amber-50';
			if (winnerSide && isThisSideWinner) {
				return pickedBase + ' shadow-[0_0_18px_rgba(52,211,153,0.35)]';
			}
			if (winnerSide && !isThisSideWinner) {
				return pickedBase + ' shadow-[0_0_14px_rgba(251,191,36,0.3)]';
			}
			return pickedBase + ' shadow-[0_0_12px_rgba(251,191,36,0.25)]';
		}

		if (winnerSide && isThisSideWinner) {
			return base + ' border border-emerald-400/30 bg-emerald-400/5 text-slate-50';
		}

		return base + ' border border-white/0 bg-white/0 text-slate-100';
	}

	function rightBadge(p: Participant) {
		const winnerSide = match.result?.winner;
		if (!p.ready) return null;
		if (winnerSide) {
			if (winnerSide === p.side) return 'winner';
			return 'loser';
		}
		return null;
	}
</script>

<div
	class="min-h-[66px] rounded-2xl border border-white/5 bg-slate-950/30 p-3 shadow-[0_18px_40px_rgba(0,0,0,0.25)]"
>
	<div
		class="mb-2 flex items-center justify-between text-[10px] tracking-wide text-white/35 uppercase"
	>
		<span>{match.label ?? 'Match'}</span>
		<span>BO{match.bo}</span>
	</div>

	<div class="space-y-1">
		{#each participants as p}
			<button
				type="button"
				class={rowClass(p)}
				on:click={() => handlePick(p)}
				disabled={locked || !p.ready}
			>
				<div class="flex min-w-0 items-center gap-2">
					{#if isSelected(p.id)}
						<span
							class="h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.8)]"
							aria-label="your pick"
						></span>
					{/if}
					<span class="truncate">{p.name}</span>
				</div>

				{#if rightBadge(p) === 'winner'}
					<span
						class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[11px] font-bold text-slate-950"
						aria-label="correct"
					>
						✓
					</span>
				{:else if rightBadge(p) === 'loser'}
					<span
						class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-400 text-[11px] font-bold text-slate-950"
						aria-label="incorrect"
					>
						✕
					</span>
				{/if}
			</button>
		{/each}
	</div>
</div>
