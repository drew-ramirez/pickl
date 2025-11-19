<script lang="ts">
	import { onMount } from 'svelte';

	// destructure from $props(); no generics
	type NavLink = {
		label: string;
		href: string;
		active?: boolean;
	};

	const {
		selectedTournamentName,
		isSaving,
		saveError,
		closeAt = null,
		locked = false,
		navLinks = [] as NavLink[],
		computationStatus = null,
		computationCompletedAt = null
	} = $props();

	let now = $state(Date.now());

	onMount(() => {
		const tick = setInterval(() => {
			now = Date.now();
		}, 1000);
		return () => clearInterval(tick);
	});

	const closeTimestamp = $derived(closeAt ? new Date(closeAt).getTime() : null);
	const remainingMs = $derived(closeTimestamp !== null ? closeTimestamp - now : null);
	const isLocked = $derived(Boolean(locked) || (remainingMs !== null && remainingMs <= 0));

	function formatCountdown(ms: number): string {
		const totalSeconds = Math.max(0, Math.floor(ms / 1000));
		const days = Math.floor(totalSeconds / 86400);
		const hours = Math.floor((totalSeconds % 86400) / 3600);
		const minutes = Math.floor((totalSeconds % 3600) / 60);
		const seconds = totalSeconds % 60;
		const parts: string[] = [];
		if (days) parts.push(`${days}d`);
		if (days || hours) parts.push(`${hours.toString().padStart(2, '0')}h`);
		parts.push(`${minutes.toString().padStart(2, '0')}m`);
		parts.push(`${seconds.toString().padStart(2, '0')}s`);
		return parts.join(' ');
	}

	const countdownLabel = $derived(
		closeTimestamp === null
			? null
			: isLocked
				? 'Submissions locked'
				: remainingMs === null
					? null
					: `Locks in ${formatCountdown(remainingMs)}`
	);

	const computationBadge = $derived(() => {
		if (computationStatus === 'processing') {
			return {
				label: 'Results processing…',
				class:
					'rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-amber-100'
			};
		}
		if (computationStatus === 'processed') {
			const formatted = computationCompletedAt
				? (() => {
						const date = new Date(computationCompletedAt);
						return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
					})()
				: null;
			return {
				label: formatted ? `Results processed ${formatted}` : 'Results processed',
				class:
					'rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-emerald-100'
			};
		}
		return null;
	});
</script>

<header
	class="flex flex-col gap-4 border-b border-slate-900/60 pb-4 md:flex-row md:items-end md:justify-between"
>
	<div class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Pick&#39;Ems</h2>
		<p class="text-sm text-slate-400"></p>
		{#if navLinks?.length}
			<nav class="flex flex-wrap gap-2 pt-2">
				{#each navLinks as link}
					<a
						href={link.href}
						class={`rounded-lg border px-4 py-2 text-xs font-semibold tracking-[0.15em] uppercase transition ${
							link.active
								? 'border-pink-400/80 bg-pink-500/15 text-pink-100 shadow-[0_10px_25px_rgba(236,72,153,0.25)]'
								: 'border-slate-800/70 bg-slate-950/30 text-slate-300 hover:border-pink-400/50 hover:text-slate-100'
						}`}
					>
						{link.label}
					</a>
				{/each}
			</nav>
		{/if}
	</div>

	<div class="flex flex-col items-start gap-1 text-xs text-slate-500 md:items-end md:text-right">
		{#if computationBadge}
			<span class={computationBadge.class}>{computationBadge.label}</span>
		{/if}
		{#if saveError}
			<span class="rounded-full bg-red-500/10 px-2 py-0.5 text-red-300">
				Failed to save. Changes will retry automatically.
			</span>
		{:else if isSaving}
			<span class="rounded-full bg-indigo-500/10 px-2 py-0.5 text-indigo-200">Saving...</span>
		{:else if countdownLabel}
			<span
				class={`rounded-full px-2 py-0.5 ${
					isLocked
						? 'border border-rose-500/40 bg-rose-500/10 text-rose-200'
						: 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
				}`}
			>
				{countdownLabel}
			</span>
		{:else}
			<span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400">
				No deadline has been set.
			</span>
		{/if}
	</div>
</header>
