<script lang="ts">
	import { onMount } from 'svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';

	// destructure from $props(); no generics
	type NavLink = {
		label: string;
		href: string;
		active?: boolean;
		disabled?: boolean;
	};

	const {
		selectedTournamentName,
		isSaving,
		saveError,
		closeAt = null,
		locked = false,
		navLinks = [] as NavLink[]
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
</script>

<header class="space-y-3">
	<div class="space-y-1">
		<h2 class="text-2xl font-semibold text-[var(--text-default)]">Pick'Ems</h2>
		<p class="text-sm text-[var(--text-muted)]">Manage predictions for this collection.</p>
		{#if selectedTournamentName}
			<p class="text-sm text-[var(--text-muted)]">{selectedTournamentName}</p>
		{/if}
	</div>

	{#if navLinks?.length}
		<TabNav
			items={navLinks.map((link) => ({
				label: link.label,
				href: link.href,
				active: Boolean(link.active),
				disabled: Boolean(link.disabled)
			}))}
		/>
	{/if}

	{#if saveError}
		<p class="text-xs text-rose-600">Failed to save. Changes will retry automatically.</p>
	{:else if isSaving}
		<p class="text-xs text-[var(--text-muted)]">Saving...</p>
	{:else if countdownLabel}
		<p class={`text-xs ${isLocked ? 'text-rose-600' : 'text-emerald-700'}`}>{countdownLabel}</p>
	{:else}
		<p class="text-xs text-[var(--text-muted)]">No deadline has been set.</p>
	{/if}
</header>
