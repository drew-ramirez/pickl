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
    variant?: 'underline' | 'pills';
  }>();

  const items = $derived(props.items ?? []);
  const className = $derived(props.class ?? '');
  const variant = $derived(props.variant ?? 'underline');
  const dispatch = createEventDispatcher<{ select: { item: TabNavItem } }>();

  const underlineBaseClasses =
    'relative inline-flex min-h-10 items-center justify-center border-b-2 [border-bottom-color:transparent] px-0.5 py-2 text-sm transition';
  const underlineActiveClasses =
    'font-bold text-[var(--color-accent)] [border-bottom-color:var(--color-accent)]';
  const underlineInactiveClasses =
    'font-bold text-[rgba(226,232,255,0.86)] hover:text-[rgb(216,204,255)] hover:[border-bottom-color:rgba(99,102,241,0.88)]';
  const pillBaseClasses =
    'inline-flex min-h-10 items-center justify-center rounded-[5px] border px-4 py-2 text-sm transition';
  const pillActiveClasses =
    'border-[var(--color-accent)] bg-[var(--color-accent)] font-bold text-black shadow-[0_0_14px_rgba(97,1,255,0.34)] hover:brightness-110';
  const pillInactiveClasses =
    'border-transparent bg-[var(--surface-card)] font-normal text-white/60 hover:border-[rgba(205,211,248,0.18)] hover:text-white/85 hover:brightness-110';
  const disabledClasses = 'pointer-events-none cursor-not-allowed opacity-45';

  const baseClasses = $derived(
    variant === 'pills' ? pillBaseClasses : underlineBaseClasses,
  );
  const activeClasses = $derived(
    variant === 'pills' ? pillActiveClasses : underlineActiveClasses,
  );
  const inactiveClasses = $derived(
    variant === 'pills' ? pillInactiveClasses : underlineInactiveClasses,
  );
  const navClass = $derived(
    variant === 'pills'
      ? `flex flex-wrap items-center gap-2 ${className}`
      : `flex flex-wrap items-center gap-x-6 gap-y-1 ${className}`,
  );

  function handleSelect(item: TabNavItem) {
    if (item.disabled) return;
    dispatch('select', { item });
  }

  function preventDisabledNavigation(event: MouseEvent) {
    event.preventDefault();
  }
</script>

<nav class={navClass}>
  {#each items as item (item.href ?? item.value ?? item.label)}
    {#if item.href}
      <a
        href={item.href}
        class={`${baseClasses} ${item.active ? activeClasses : inactiveClasses} ${item.disabled ? disabledClasses : ''}`}
        aria-current={item.active ? 'page' : undefined}
        aria-disabled={item.disabled}
        tabindex={item.disabled ? -1 : undefined}
        onclick={item.disabled ? preventDisabledNavigation : undefined}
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
