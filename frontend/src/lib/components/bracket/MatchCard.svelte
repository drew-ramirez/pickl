<script lang="ts">
	import type { Match } from '$lib/types/bracket';
	import { resolved, updateResult } from '$lib/stores/bracket';
	import { removeMatchRect, setHoveredMatch, updateMatchRect } from '$lib/stores/connectors';
	import { afterUpdate, onDestroy, onMount } from 'svelte';
	export let match: Match;
	export let compact = false;
	export let variant: 'default' | 'swiss' = 'default';
	export let showFooter: boolean | undefined = undefined;

	let a = match.result?.a ?? 0;
	let b = match.result?.b ?? 0;
	let cardEl: HTMLDivElement | undefined;
	let resizeObserver: ResizeObserver | undefined;
	let scheduled = 0;
	let currentMatchId = match.id;
	$: matchLabel = `${$resolved.nameOf(match.a)} vs ${$resolved.nameOf(match.b)}`;
	$: footerVisible = showFooter ?? variant !== 'swiss';
	$: isSwiss = variant === 'swiss';

	const teamInitial = (slot: Match['a']) => {
		const name = $resolved.nameOf(slot);
		const trimmed = name?.trim();
		if (!trimmed) return '?';
		const cleaned = trimmed.replace(/[^A-Za-z0-9]/g, '');
		const initial = cleaned.charAt(0) || trimmed.charAt(0);
		return initial.toUpperCase();
	};

	$: cardClass = isSwiss
		? 'group relative flex flex-col rounded-[8px] border border-white/12 bg-white/[0.04] px-3 py-2 transition-transform duration-150 ease-out hover:-translate-y-[1px] focus-within:-translate-y-[1px] focus-within:ring-2 focus-within:ring-white/35 focus-within:ring-offset-2'
		: compact
			? 'min-h-[56px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-2'
			: 'min-h-[64px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-3';

	$: inputClass = isSwiss
		? 'h-[26px] w-9 rounded-full bg-white/[0.14] text-center text-[12px] font-semibold text-white/90 tabular-nums focus:outline-none focus:ring-2 focus:ring-white/40 focus:ring-offset-0'
		: compact
			? 'w-8 rounded bg-white/10 px-1 py-0.5 text-[11px] tabular-nums'
			: 'w-10 rounded bg-white/10 px-1 py-0.5 text-xs tabular-nums';

	$: nameClass = isSwiss
		? 'truncate text-[12px] font-semibold text-white/90'
		: compact
			? 'truncate text-[13px]'
			: 'truncate text-sm';

	$: rowClass = isSwiss
		? 'grid h-[28px] grid-cols-[1fr_auto] items-center gap-2'
		: 'mt-1 flex items-center justify-between';

	$: dotClass = isSwiss
		? 'hidden'
		: compact
			? 'h-1.5 w-1.5 rounded-full bg-white/40'
			: 'h-2.5 w-2.5 rounded-full bg-white/10';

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
	class={cardClass}
	on:mouseenter={handleMouseEnter}
	on:mouseleave={handleMouseLeave}
	role={isSwiss ? 'listitem' : 'group'}
	aria-label={matchLabel}
>
	{#if isSwiss}
		<div class="flex flex-col gap-1">
			<div class={`${rowClass}`}>
				<div class="flex min-w-0 items-center gap-2 overflow-hidden">
					<span
						class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/15 text-[9px] font-semibold text-white/80 lg:h-5 lg:w-5 lg:text-[11px]"
					>
						{teamInitial(match.a)}
					</span>
					<span class={nameClass}>{$resolved.nameOf(match.a)}</span>
				</div>
				<input type="number" min="0" class={inputClass} bind:value={a} on:change={commit} />
			</div>

			<div class="h-px w-full bg-white/12"></div>

			<div class={`${rowClass}`}>
				<div class="flex min-w-0 items-center gap-2 overflow-hidden">
					<span
						class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/15 text-[9px] font-semibold text-white/80 lg:h-5 lg:w-5 lg:text-[11px]"
					>
						{teamInitial(match.b)}
					</span>
					<span class={nameClass}>{$resolved.nameOf(match.b)}</span>
				</div>
				<input type="number" min="0" class={inputClass} bind:value={b} on:change={commit} />
			</div>
		</div>

		<div
			class="pointer-events-none absolute inset-0 rounded-[8px] opacity-0 transition group-hover:opacity-100"
			aria-hidden="true"
		>
			<span
				class="absolute inset-y-0 right-0 w-[6px] translate-x-[3px] bg-gradient-to-r from-transparent to-white/12"
			></span>
		</div>
	{:else}
		<div class="flex items-center justify-between">
			<div class="flex min-w-0 items-center gap-2">
				<span class={dotClass}></span>
				<span class={nameClass}>{$resolved.nameOf(match.a)}</span>
			</div>
			<input type="number" min="0" class={inputClass} bind:value={a} on:change={commit} />
		</div>

		<div class={rowClass}>
			<div class="flex min-w-0 items-center gap-2">
				<span class={dotClass}></span>
				<span class={nameClass}>{$resolved.nameOf(match.b)}</span>
			</div>
			<input type="number" min="0" class={inputClass} bind:value={b} on:change={commit} />
		</div>

		{#if footerVisible}
			<div
				class={compact
					? 'mt-1 text-[10px] tracking-wide text-white/40 uppercase'
					: 'mt-2 text-[11px] tracking-wide text-white/40 uppercase'}
			>
				Best of {match.bo}
			</div>
		{/if}
	{/if}
</div>
