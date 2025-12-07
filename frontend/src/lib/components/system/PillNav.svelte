<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	type PillItem = {
		label: string;
		value?: string;
		href?: string;
		active?: boolean;
		disabled?: boolean;
		tooltip?: string;
	};

	const props = $props<{
		items: PillItem[];
		class?: string;
	}>();

	const items = $derived(props.items ?? []);
	const className = $derived(props.class ?? '');
	const dispatch = createEventDispatcher<{ select: { item: PillItem } }>();

	const baseClasses =
		'rounded-full border px-4 py-1.5 text-xs font-semibold transition inline-flex items-center';
	const activeClasses =
		'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]';
	const inactiveClasses =
		'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-700 hover:text-slate-100';
	const disabledClasses = 'pointer-events-none opacity-60 cursor-not-allowed';

	function handleSelect(item: PillItem) {
		if (item.disabled) return;
		dispatch('select', { item });
	}
</script>

<nav class={`flex flex-wrap items-center gap-2 ${className}`}>
	{#each items as item}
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
				on:click={() => handleSelect(item)}
			>
				{item.label}
			</button>
		{/if}
	{/each}
</nav>
