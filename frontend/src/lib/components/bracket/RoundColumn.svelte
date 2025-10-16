<script lang="ts">
	import type { Match } from '$lib/types/bracket';
	import MatchCard from './MatchCard.svelte';
	import { onMount, tick } from 'svelte';

	export let title = 'Round';
	export let matches: Match[] = [];
	// 0 based index of this column within its lane
	export let roundIndex = 0;
	// lane: 'upper' | 'lower' | 'finals' | undefined (single)
	export let lane: 'upper' | 'lower' | 'finals' | undefined = undefined;

	// compact base spacing for round 1 
	export let baseGap = 12;
	//optional nudge to push entire lane downward (used on lower)
	export let laneTopPad = 0;

	let cardH = 84; // fallback
	let listEl: HTMLDivElement;

	// measure a real card so math stays correct if styles change
	async function measureCardHeight() {
		await tick();
		const probe = listEl?.querySelector<HTMLElement>('.js-card');
		if (!probe) return;
		const apply = () => {
			cardH = Math.max(1, probe.offsetHeight);
		};
		apply();
		const ro = new ResizeObserver(apply);
		ro.observe(probe);
	}
	onMount(measureCardHeight);

	const block = () => cardH + baseGap;

	// Map lane+roundIndex -> effective round for vertical window sizing 
	function effRound(): number {
		if (lane === 'lower') {
			// Two LB rounds per step: (0,1) -> 1, (2,3) -> 2, ...
			return Math.max(1, Math.ceil((roundIndex + 1) / 2));
		}
		// upper/finals/single
		return roundIndex;
	}

	// top offset for first card so its center sits mid-window
	function firstTopForRound(r: number): number {
		const windowHeight = block() * (1 << r); // block * 2^r
		return Math.max(0, windowHeight / 2 - cardH / 2) + laneTopPad;
	}

	// distance from one card's top to the next card's top (same column)
	function stepGapForRound(r: number): number {
		const windowHeight = block() * (1 << r);
		return Math.max(0, windowHeight - cardH);
	}

	function topMarginForIndex(i: number): number {
		// Round-1 compaction for single/upper lanes
		if (!lane || lane === 'upper') {
			if (roundIndex === 0) return i === 0 ? laneTopPad : baseGap;
		}
		const r = effRound();
		if (i === 0) return firstTopForRound(r);
		return stepGapForRound(r);
	}
</script>

<div class="w-[280px] shrink-0 snap-start">
	<div
		class="mb-2 flex h-7 items-center justify-between px-2 text-[11px] uppercase tracking-wide text-white/50"
	>
		<span>{title}</span>
		<div class="flex gap-1">
			<span class="h-1.5 w-1.5 rounded-[2px] bg-white/10"></span>
			<span class="h-1.5 w-1.5 rounded-[2px] bg-white/10"></span>
			<span class="h-1.5 w-1.5 rounded-[2px] bg-white/10"></span>
		</div>
	</div>

	<div bind:this={listEl}>
		{#each matches as m, i}
			<div style="margin-top: {topMarginForIndex(i)}px;">
				<div class="js-card">
					<MatchCard match={m} />
				</div>
			</div>
		{/each}
	</div>
</div>
