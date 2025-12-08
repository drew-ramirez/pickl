<script lang="ts">
	import { createEventDispatcher, onMount } from 'svelte';

	export type ScopeOption = { type: 'option'; value: string; label: string };
	export type ScopeGroup = { type: 'group'; label: string };
	export type ScopeItem = ScopeOption | ScopeGroup;

	const props = $props<{
		label: string;
		items: ScopeItem[];
		value: string;
		buttonClass?: string;
		menuClass?: string;
	}>();

	const dispatch = createEventDispatcher<{ select: { value: string } }>();

	const items = $derived(props.items);
	const value = $derived(props.value);
	const label = $derived(props.label ?? '');
	const buttonClass = $derived(props.buttonClass ?? '');
	const menuClass = $derived(props.menuClass ?? '');

	let open = $state(false);
	let activeIdx = $state(0);

	const labelFor = (v: string): string => {
		for (const it of items) {
			if (it.type === 'option' && it.value === v) return it.label;
		}
		const fallback = items.find((it: ScopeItem) => it.type === 'option') as
			| ScopeOption
			| undefined;
		return fallback?.label ?? v;
	};

	const indexOf = (v: string): number => {
		let idx = items.findIndex(
			(it: ScopeItem) => it.type === 'option' && it.value === v
		);
		if (idx === -1) idx = items.findIndex((it: ScopeItem) => it.type === 'option');
		return Math.max(idx, 0);
	};

	const nextSelectable = (from: number, dir: 1 | -1): number => {
		const n = items.length;
		let i = from;
		for (let step = 0; step < n; step++) {
			i = (i + dir + n) % n;
			if (items[i]?.type === 'option') return i;
		}
		return from;
	};

	function openMenu() {
		activeIdx = indexOf(value);
		open = true;
	}

	function closeMenu() {
		open = false;
	}

	function choose(v: string) {
		dispatch('select', { value: v });
		closeMenu();
	}

	function onButtonKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			openMenu();
		}
	}

	function onListKey(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			activeIdx = nextSelectable(activeIdx, 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			activeIdx = nextSelectable(activeIdx, -1);
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			const current = items[activeIdx];
			if (current?.type === 'option') choose(current.value);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			closeMenu();
		}
	}

	function handlePointerDown(event: PointerEvent) {
		const target = event.target as HTMLElement | null;
		if (!target?.closest('[data-popover="scope-dropdown"]')) closeMenu();
	}

	onMount(() => {
		if (typeof document === 'undefined') return;
		document.addEventListener('pointerdown', handlePointerDown);
		return () => document.removeEventListener('pointerdown', handlePointerDown);
	});
</script>

<!-- high z-index on the container so this stacking context sits above the stats content -->
<div
	class="relative"
	data-popover="scope-dropdown"
	style="z-index: 2000;"
>
	<button
		type="button"
		class={`inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06]
			px-3 py-2 text-sm font-semibold text-slate-100 hover:border-white/20
			focus:border-pink-400/60 focus:outline-none ${buttonClass}`}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls="scope-listbox"
		aria-label={label || labelFor(value)}
		onclick={() => (open ? closeMenu() : openMenu())}
		onkeydown={onButtonKey}
	>
		{labelFor(value)}
		<span class="-mr-1 text-slate-400">▾</span>
	</button>

	{#if open}
		<div
			id="scope-listbox"
			role="listbox"
			tabindex="0"
			onkeydown={onListKey}
			class={`absolute right-0 mt-1 w-80 overflow-hidden rounded-xl
				border border-white/10 bg-slate-950 shadow-[0_24px_96px_rgba(0,0,0,0.60)] ring-1
				ring-white/8 ${menuClass}`}
			aria-activedescendant={`scope-opt-${activeIdx}`}
			style="z-index: 2100;"
		>
			{#each items as it, i}
				{#if it.type === 'group'}
					<div
						role="presentation"
						class="px-3 py-1.5 text-[11px] font-bold tracking-[0.2em] text-slate-400/85 uppercase"
					>
						{it.label}
					</div>
				{:else}
					<button
						id={`scope-opt-${i}`}
						role="option"
						type="button"
						aria-selected={value === it.value}
						class={`block w-full cursor-pointer px-3 py-2 text-left text-sm
							${i === activeIdx ? 'bg-white/[0.08] text-white' : 'text-slate-200 hover:bg-white/[0.06]'}
							${value === it.value ? 'font-semibold' : ''}`}
						onmouseenter={() => (activeIdx = i)}
						onclick={() => choose(it.value)}
					>
						{it.label}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>
