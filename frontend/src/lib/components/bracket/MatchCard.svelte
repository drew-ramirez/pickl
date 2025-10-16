<script lang="ts">
	import type { Match } from '$lib/types/bracket';
	import { resolved, updateResult } from '$lib/stores/bracket';
	import {
		removeMatchRect,
		setHoveredMatch,
		updateMatchRect
	} from '$lib/stores/connectors';
	import { afterUpdate, onDestroy, onMount } from 'svelte';
	export let match: Match;
	export let compact = false;

	let a = match.result?.a ?? 0;
	let b = match.result?.b ?? 0;
	let cardEl: HTMLDivElement | undefined;
	let resizeObserver: ResizeObserver | undefined;
	let scheduled = 0;
	let currentMatchId = match.id;
	$: matchLabel = `${$resolved.nameOf(match.a)} vs ${$resolved.nameOf(match.b)}`;

	function commit() {
		updateResult(match.id, a, b);
	}

	const measure = () => {
		if (!cardEl) return;
		updateMatchRect(match.id, cardEl.getBoundingClientRect());
	};

	const scheduleMeasure = () => {
		if (scheduled) return;
		scheduled = requestAnimationFrame(() => {
			scheduled = 0;
			measure();
		});
	};

	function handleResize() {
		scheduleMeasure();
	}

	onMount(() => {
		scheduleMeasure();
		resizeObserver = new ResizeObserver(() => scheduleMeasure());
		if (cardEl) resizeObserver.observe(cardEl);
		window.addEventListener('resize', handleResize);
		window.addEventListener('scroll', handleResize, true);
		return () => {
			if (resizeObserver && cardEl) resizeObserver.unobserve(cardEl);
			resizeObserver = undefined;
			window.removeEventListener('resize', handleResize);
			window.removeEventListener('scroll', handleResize, true);
		};
	});

	afterUpdate(() => {
		scheduleMeasure();
	});

	onDestroy(() => {
		if (scheduled) {
			cancelAnimationFrame(scheduled);
			scheduled = 0;
		}
		removeMatchRect(match.id);
	});

	function handleMouseEnter() {
		setHoveredMatch(match.id);
	}

	function handleMouseLeave() {
		setHoveredMatch(null);
	}

	$: if (match.id !== currentMatchId) {
		removeMatchRect(currentMatchId);
		setHoveredMatch(null);
		currentMatchId = match.id;
		scheduleMeasure();
	}
</script>

<div
	bind:this={cardEl}
	class={compact
		? 'min-h-[56px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-2'
		: 'min-h-[64px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-3'}
	on:mouseenter={handleMouseEnter}
	on:mouseleave={handleMouseLeave}
	role="group"
	aria-label={matchLabel}
>
	<div class="flex items-center justify-between">
		<div class="flex min-w-0 items-center gap-2">
			<span class="h-2.5 w-2.5 rounded-full bg-white/10"></span>
			<span class={compact ? 'truncate text-[13px]' : 'truncate text-sm'}
				>{$resolved.nameOf(match.a)}</span
			>
		</div>
		<input
			type="number"
			min="0"
			class={compact
				? 'w-8 rounded bg-white/10 px-1 py-0.5 text-[11px] tabular-nums'
				: 'w-10 rounded bg-white/10 px-1 py-0.5 text-xs tabular-nums'}
			bind:value={a}
			on:change={commit}
		/>
	</div>

	<div
		class={compact
			? 'mt-1 flex items-center justify-between'
			: 'mt-2 flex items-center justify-between'}
	>
		<div class="flex min-w-0 items-center gap-2">
			<span class="h-2.5 w-2.5 rounded-full bg-white/10"></span>
			<span class={compact ? 'truncate text-[13px]' : 'truncate text-sm'}
				>{$resolved.nameOf(match.b)}</span
			>
		</div>
		<input
			type="number"
			min="0"
			class={compact
				? 'w-8 rounded bg-white/10 px-1 py-0.5 text-[11px] tabular-nums'
				: 'w-10 rounded bg-white/10 px-1 py-0.5 text-xs tabular-nums'}
			bind:value={b}
			on:change={commit}
		/>
	</div>

	<div
		class={compact
			? 'mt-1 text-[10px] uppercase tracking-wide text-white/40'
			: 'mt-2 text-[11px] uppercase tracking-wide text-white/40'}
	>
		Best of {match.bo}
	</div>
</div>
