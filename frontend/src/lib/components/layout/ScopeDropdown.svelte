<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import { tick } from 'svelte';
  import { portal } from '$lib/components/system/portal';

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
  let buttonNode = $state<HTMLButtonElement | null>(null);
  let menuStyle = $state('');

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
      (it: ScopeItem) => it.type === 'option' && it.value === v,
    );
    if (idx === -1)
      idx = items.findIndex((it: ScopeItem) => it.type === 'option');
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
    void tick().then(updateMenuPosition);
  }

  function closeMenu() {
    open = false;
  }

  function updateMenuPosition() {
    if (!open || !buttonNode || typeof window === 'undefined') return;

    const rect = buttonNode.getBoundingClientRect();
    const top = Math.round(rect.bottom + 6);
    const right = Math.max(Math.round(window.innerWidth - rect.right), 16);
    menuStyle = [
      'position: fixed',
      `top: ${top}px`,
      `right: ${right}px`,
      'z-index: 5000',
      `max-height: min(24rem, calc(100vh - ${top + 16}px))`,
    ].join('; ');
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

<svelte:window onresize={updateMenuPosition} onscroll={updateMenuPosition} />

<!-- high z-index on the container so this stacking context sits above the stats content -->
<div class="relative" data-popover="scope-dropdown" style="z-index: 2000;">
  <button
    bind:this={buttonNode}
    type="button"
    class={`inline-flex min-h-9 max-w-[min(22rem,calc(100vw-2rem))] items-center gap-2 rounded-[5px] border border-[rgba(156,106,255,0.42)] bg-[var(--surface-accent-muted)]
			px-3 py-2 text-sm font-semibold text-white hover:border-[rgba(99,102,241,0.88)] hover:text-[rgb(165,180,252)]
			focus:outline-none ${buttonClass}`}
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-controls="scope-listbox"
    aria-label={label || labelFor(value)}
    onclick={() => (open ? closeMenu() : openMenu())}
    onkeydown={onButtonKey}
  >
    <span class="min-w-0 truncate">{labelFor(value)}</span>
    <svg
      class="-mr-1 h-4 w-4 text-[var(--text-subtle)]"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M5.5 7.5 10 12l4.5-4.5h-9Z" />
    </svg>
  </button>

  {#if open}
    <div
      use:portal
      id="scope-listbox"
      data-popover="scope-dropdown"
      role="listbox"
      tabindex="0"
      onkeydown={onListKey}
      class={`scrollbar-theme w-80 max-w-[calc(100vw-2rem)] overflow-auto rounded-[8px]
				border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] shadow-xl ${menuClass}`}
      aria-activedescendant={`scope-opt-${activeIdx}`}
      style={menuStyle}
    >
      {#each items as it, i (it.type === 'option' ? it.value : it.label)}
        {#if it.type === 'group'}
          <div
            role="presentation"
            class="section-header px-3 py-1.5 text-xs font-bold text-[var(--color-accent)]"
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
							${i === activeIdx ? 'bg-[var(--surface-accent-muted)] text-white' : 'text-white/78 hover:bg-[var(--surface-accent-muted)] hover:text-white'}
							${value === it.value ? 'font-semibold text-[var(--color-accent)]' : ''}`}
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
