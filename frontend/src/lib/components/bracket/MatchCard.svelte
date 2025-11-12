<script lang="ts">
	import { browser } from '$app/environment';
	import type { Match } from '$lib/types/bracket';
	import { resolved, updateResult } from '$lib/stores/bracket';
	import { removeMatchRect, setHoveredMatch, updateMatchRect } from '$lib/stores/connectors';
	import { onMount, onDestroy } from 'svelte';

	// props (runes)
	const p = $props<{
		match: Match;
		compact?: boolean;
		variant?: 'default' | 'swiss';
		showFooter?: boolean;
		editable?: boolean;
	}>();

	const match = $derived(p.match);
	const compact = $derived(p.compact ?? false);
	const variant = $derived(p.variant ?? 'default');
	const showFooter = $derived(p.showFooter);
	const editable = $derived(p.editable ?? true);

	const isSwiss = $derived(variant === 'swiss');
	const footerVisible = $derived(showFooter ?? variant !== 'swiss');

	// local state
	let a = $state(0);
	let b = $state(0);
	let cardEl = $state<HTMLDivElement | null>(null);
	let resizeObserver = $state<ResizeObserver | null>(null);
	let scheduled = $state(0);

	// track match switches
	let currentMatchId = $state('');
	let lastMatchId = $state<string | null>(null);

	// derived from store
	const infoA = $derived($resolved.slotInfo(match.a));
	const infoB = $derived($resolved.slotInfo(match.b));
	const nameA = $derived(infoA.name);
	const nameB = $derived(infoB.name);
	const matchLabel = $derived(`${nameA} vs ${nameB}`);

	// win logic: “best of N” → first to floor(N/2)+1
	const winTarget = $derived(Math.floor(match.bo / 2) + 1);
	const maxScore = $derived(a > b ? a : b);
	const isSeriesComplete = $derived(maxScore >= winTarget);
	const teamALoses = $derived(isSeriesComplete && a < b);
	const teamBLoses = $derived(isSeriesComplete && b < a);

	const teamInitial = (slot: Match['a']) => {
		const name = $resolved.nameOf(slot);
		const trimmed = name?.trim();
		if (!trimmed) return '?';
		const cleaned = trimmed.replace(/[^A-Za-z0-9]/g, '');
		const initial = cleaned.charAt(0) || trimmed.charAt(0);
		return initial.toUpperCase();
	};

	const cardClass = $derived(
		isSwiss
			? 'group relative flex flex-col rounded-[8px] border border-white/12 bg-white/[0.04] px-3 py-2 transition-transform duration-150 ease-out hover:-translate-y-[1px] focus-within:-translate-y-[1px] focus-within:ring-2 focus-within:ring-white/35 focus-within:ring-offset-2'
			: compact
				? 'min-h-[56px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-2'
				: 'min-h-[64px] rounded-2xl border border-white/5 bg-gradient-to-br from-white/[0.03] to-white/[0.01] p-3'
	);

	const inputClass = $derived(
		isSwiss
			? 'h-[26px] w-9 rounded-full bg-white/[0.14] text-center text-[12px] font-semibold text-white/90 tabular-nums focus:outline-none focus:ring-2 focus:ring-white/40 focus:ring-offset-0'
			: compact
				? 'w-8 rounded bg-white/10 px-1 py-0.5 text-[11px] tabular-nums'
				: 'w-10 rounded bg-white/10 px-1 py-0.5 text-xs tabular-nums'
	);

	// reserve a little room on the right
	const stepperInputClass = $derived(
		isSwiss
			? inputClass
			: `${inputClass} pr-5 appearance-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`
	);

	// stepper: match container height
	const controlsClass = $derived(
		compact
			? 'pointer-events-auto absolute inset-y-0 right-0 flex h-full w-4 flex-col overflow-hidden rounded-[3px] bg-white/8 opacity-0 transition group-hover:opacity-100'
			: 'pointer-events-auto absolute inset-y-0 right-0 flex h-full w-4 flex-col overflow-hidden rounded-[3px] bg-white/8 opacity-0 transition group-hover:opacity-100'
	);

	const controlButtonBase =
		'flex-1 flex items-center justify-center text-white leading-none transition focus:outline-none focus-visible:ring-1 focus-visible:ring-white/35';
	const controlButtonUpperClass = $derived(
		`${controlButtonBase} text-[5px] bg-white/25 hover:bg-white/35`
	);
	const controlButtonLowerClass = $derived(
		`${controlButtonBase} text-[5px] bg-white/15 border-t border-white/15 hover:bg-white/25`
	);

	const nameClass = $derived(
		isSwiss
			? 'truncate text-[12px] font-semibold text-white/90'
			: compact
				? 'truncate text-[13px]'
				: 'truncate text-sm'
	);

	const rowClass = $derived(
		isSwiss
			? 'grid h-[28px] grid-cols-[1fr_auto] items-center gap-2'
			: 'mt-1 flex items-center justify-between'
	);

	const baseDotClass = $derived(
		isSwiss ? 'hidden' : compact ? 'h-1.5 w-1.5 rounded-full' : 'h-2.5 w-2.5 rounded-full'
	);

	const dotColorClass = (info: { status: string }, isLoser = false) => {
		if (isSwiss) return baseDotClass;
		if (isLoser) return `${baseDotClass} bg-rose-500/85 shadow-[0_0_9px_rgba(244,63,94,0.4)]`;
		const winnerGlow = `${baseDotClass} bg-emerald-400/85 shadow-[0_0_14px_rgba(16,185,129,0.55)]`;
		switch (info.status) {
			case 'tbd':
				return `${baseDotClass} bg-white/20`;
			case 'bye':
				return `${baseDotClass} bg-white/30`;
			case 'winner':
			case 'seed':
				return winnerGlow;
			case 'loser':
				return `${baseDotClass} bg-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.45)]`;
			default:
				return `${baseDotClass} bg-emerald-300/80 shadow-[0_0_9px_rgba(16,185,129,0.4)]`;
		}
	};

	function commit() {
		if (!editable) return;
		updateResult(match.id, a, b);
	}

	const measure = () => {
		if (!cardEl) return;
		updateMatchRect(match.id, cardEl.getBoundingClientRect());
	};

	const scheduleMeasure = () => {
		if (!browser || scheduled) return;
		scheduled = requestAnimationFrame(() => {
			scheduled = 0;
			measure();
		});
	};

	function handleResize() {
		scheduleMeasure();
	}

	onMount(() => {
		if (!browser) return;
		scheduleMeasure();
		resizeObserver = new ResizeObserver(() => scheduleMeasure());
		if (cardEl && resizeObserver) resizeObserver.observe(cardEl);
		window.addEventListener('resize', handleResize);
		window.addEventListener('scroll', handleResize, true);
	});

	onDestroy(() => {
		if (!browser) {
			removeMatchRect(match.id);
			return;
		}
		if (scheduled) {
			cancelAnimationFrame(scheduled);
			scheduled = 0;
		}
		if (resizeObserver && cardEl) resizeObserver.unobserve(cardEl);
		resizeObserver = null;
		removeMatchRect(match.id);
		window.removeEventListener('resize', handleResize);
		window.removeEventListener('scroll', handleResize, true);
	});

	function handleMouseEnter() {
		setHoveredMatch(match.id);
	}

	function handleMouseLeave() {
		setHoveredMatch(null);
	}

	function normalizeScore(value: number): number {
		if (!Number.isFinite(value)) return 0;
		return Math.max(0, Math.floor(value));
	}

	function setScore(side: 'a' | 'b', rawValue: number, shouldCommit = false) {
		if (!editable) return;
		const otherScore = side === 'a' ? b : a;
		const normalizedOther = normalizeScore(otherScore);
		const maxTotal = match.bo;
		const maxForSide = Math.max(0, maxTotal - normalizedOther);
		const next = Math.min(normalizeScore(rawValue), maxForSide);

		if (side === 'a') {
			a = next;
		} else {
			b = next;
		}

		if (shouldCommit) commit();
	}

	function adjustScore(side: 'a' | 'b', delta: number) {
		if (!editable) return;
		const current = side === 'a' ? a : b;
		setScore(side, current + delta, true);
	}

	function handleInput(side: 'a' | 'b', event: Event) {
		if (!editable) return;
		const target = event.target as HTMLInputElement;
		const next = Number(target.value);
		setScore(side, Number.isNaN(next) ? 0 : next, false);
	}

	// remeasure each run
	$effect(() => {
		scheduleMeasure();
	});

	// sync with incoming match
	$effect(() => {
		const id = match.id;

		if (lastMatchId && lastMatchId !== id) {
			removeMatchRect(lastMatchId);
			setHoveredMatch(null);
		}

		a = match.result?.a ?? 0;
		b = match.result?.b ?? 0;

		currentMatchId = id;
		lastMatchId = id;

		scheduleMeasure();
	});
</script>

<div
	bind:this={cardEl}
	class={cardClass}
	onmouseenter={handleMouseEnter}
	onmouseleave={handleMouseLeave}
	role={isSwiss ? 'listitem' : 'group'}
	aria-label={matchLabel}
>
	{#if isSwiss}
		<div class="flex flex-col gap-1">
			<div class={rowClass}>
				<div class="flex min-w-0 items-center gap-2 overflow-hidden">
					<span
						class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/15 text-[9px] font-semibold text-white/80 lg:h-5 lg:w-5 lg:text-[11px]"
					>
						{teamInitial(match.a)}
					</span>
					<span class={nameClass}>{$resolved.nameOf(match.a)}</span>
				</div>
				<input
					type="number"
					min="0"
					class={inputClass}
					bind:value={a}
					onchange={commit}
					disabled={!editable}
					readonly={!editable}
				/>
			</div>

			<div class="h-px w-full bg-white/12"></div>

			<div class={rowClass}>
				<div class="flex min-w-0 items-center gap-2 overflow-hidden">
					<span
						class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/15 text-[9px] font-semibold text-white/80 lg:h-5 lg:w-5 lg:text-[11px]"
					>
						{teamInitial(match.b)}
					</span>
					<span class={nameClass}>{$resolved.nameOf(match.b)}</span>
				</div>
				<input
					type="number"
					min="0"
					class={inputClass}
					bind:value={b}
					onchange={commit}
					disabled={!editable}
					readonly={!editable}
				/>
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
		<div class={`flex items-center justify-between ${editable ? '' : 'opacity-90'}`}>
			<div class="flex min-w-0 items-center gap-2">
				<span class={dotColorClass(infoA, teamALoses)}></span>
				<span class={`${nameClass} ${teamALoses ? 'text-rose-400' : ''}`}>{nameA}</span>
			</div>
			<div class="group relative inline-flex items-stretch">
				<input
					type="number"
					min="0"
					class={stepperInputClass}
					value={a}
					oninput={(e) => handleInput('a', e)}
					onchange={commit}
					inputmode="numeric"
					disabled={!editable}
					readonly={!editable}
				/>
				{#if editable}
					<div class={controlsClass} aria-hidden="false" role="group">
						<button
							type="button"
							class={controlButtonUpperClass}
							onclick={() => adjustScore('a', 1)}
							aria-label="Increase score"
						>
							<svg width="8" height="4" viewBox="0 0 10 6" fill="none" aria-hidden="true">
								<path
									d="M1 5L5 1L9 5"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						</button>
						<button
							type="button"
							class={controlButtonLowerClass}
							onclick={() => adjustScore('a', -1)}
							aria-label="Decrease score"
						>
							<svg width="8" height="4" viewBox="0 0 10 6" fill="none" aria-hidden="true">
								<path
									d="M1 1L5 5L9 1"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						</button>
					</div>
				{/if}
			</div>
		</div>

		<div class={rowClass}>
			<div class="flex min-w-0 items-center gap-2">
				<span class={dotColorClass(infoB, teamBLoses)}></span>
				<span class={`${nameClass} ${teamBLoses ? 'text-rose-400' : ''}`}>{nameB}</span>
			</div>
			<div class="group relative inline-flex items-stretch">
				<input
					type="number"
					min="0"
					class={stepperInputClass}
					value={b}
					oninput={(e) => handleInput('b', e)}
					onchange={commit}
					inputmode="numeric"
					disabled={!editable}
					readonly={!editable}
				/>
				{#if editable}
					<div class={controlsClass} aria-hidden="false" role="group">
						<button
							type="button"
							class={controlButtonUpperClass}
							onclick={() => adjustScore('b', 1)}
							aria-label="Increase score"
						>
							<svg width="8" height="4" viewBox="0 0 10 6" fill="none" aria-hidden="true">
								<path
									d="M1 5L5 1L9 5"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						</button>
						<button
							type="button"
							class={controlButtonLowerClass}
							onclick={() => adjustScore('b', -1)}
							aria-label="Decrease score"
						>
							<svg width="8" height="4" viewBox="0 0 10 6" fill="none" aria-hidden="true">
								<path
									d="M1 1L5 5L9 1"
									stroke="currentColor"
									stroke-width="1.5"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
						</button>
					</div>
				{/if}
			</div>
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
