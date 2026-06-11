<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	export type TabNavItem = {
		label: string;
		value?: string;
		href?: string;
		active?: boolean;
		disabled?: boolean;
		tooltip?: string;
	};

	const props = $props<{
		items: TabNavItem[];
		class?: string;
	}>();

	const items = $derived(props.items ?? []);
	const className = $derived(props.class ?? '');
	const dispatch = createEventDispatcher<{ select: { item: TabNavItem } }>();

	const baseClasses =
		'inline-flex min-h-10 items-center justify-center rounded-[5px] border px-4 py-2 text-sm transition';
	const activeClasses =
		'border-[var(--color-accent)] bg-[var(--color-accent)] font-bold text-black shadow-[0_0_14px_rgba(97,1,255,0.34)] hover:brightness-110';
	const inactiveClasses =
		'border-transparent bg-[var(--surface-card)] font-normal text-white/60 hover:border-[rgba(205,211,248,0.18)] hover:text-white/85 hover:brightness-110';
	const disabledClasses = 'pointer-events-none cursor-not-allowed opacity-45';

	function handleSelect(item: TabNavItem) {
		if (item.disabled) return;
		dispatch('select', { item });
	}
</script>

<nav class={`flex flex-wrap items-center gap-2 ${className}`}>
	{#each items as item (item.href ?? item.value ?? item.label)}
		{#if item.href}
			<a
				href={item.href}
				class={`${baseClasses} ${item.active ? activeClasses : inactiveClasses} ${item.disabled ? disabledClasses : ''}`}
				aria-current={item.active ? 'page' : undefined}
				aria-disabled={item.disabled}
				title={item.tooltip}
			>
				{item.label}
			</a>
		{:else}
			<button
				type="button"
				class={`${baseClasses} ${item.active ? activeClasses : inactiveClasses} ${item.disabled ? disabledClasses : ''}`}
				aria-pressed={item.active}
				disabled={item.disabled}
				title={item.tooltip}
				onclick={() => handleSelect(item)}
			>
				{item.label}
			</button>
		{/if}
	{/each}
</nav>
