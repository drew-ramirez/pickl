<script lang="ts">
  import { onMount, tick } from 'svelte';
  import ChevronDown from '$lib/components/icons/ChevronDown.svelte';
  import { portal } from '$lib/components/system/portal';
  import type {
    CollectionRole,
    WorkspaceAdminItem,
  } from './workspace-shell-helpers';

  const props = $props<{
    items: WorkspaceAdminItem[];
    active: boolean;
    enabled?: boolean;
    menuId?: string;
    collectionRole?: CollectionRole | null;
  }>();

  const items = $derived(props.items ?? []);
  const active = $derived(props.active);
  const enabled = $derived(props.enabled ?? items.length > 0);
  const menuId = $derived(props.menuId ?? 'workspace-admin-menu');
  const collectionRole = $derived(props.collectionRole ?? null);
  const roleLabel = $derived(
    collectionRole
      ? `${collectionRole.charAt(0).toUpperCase()}${collectionRole.slice(1)} access`
      : null,
  );

  let open = $state(false);
  let buttonNode = $state<HTMLButtonElement | null>(null);
  let menuStyle = $state('');

  function closeMenu() {
    open = false;
  }

  function updateMenuPosition() {
    if (!open || !buttonNode || typeof window === 'undefined') return;

    const rect = buttonNode.getBoundingClientRect();
    const top = Math.round(rect.bottom + 8);
    const right = Math.max(Math.round(window.innerWidth - rect.right), 16);
    menuStyle = [
      'position: fixed',
      `top: ${top}px`,
      `right: ${right}px`,
      'z-index: 5000',
      `max-height: min(24rem, calc(100vh - ${top + 16}px))`,
    ].join('; ');
  }

  function openMenu() {
    open = true;
    void tick().then(updateMenuPosition);
  }

  function toggleMenu(event: MouseEvent) {
    event.stopPropagation();
    if (open) {
      closeMenu();
    } else {
      openMenu();
    }
  }

  function onButtonKey(event: KeyboardEvent) {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      event.preventDefault();
      openMenu();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
    }
  }

  function onMenuKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
    }
  }

  function handlePointerDown(event: PointerEvent) {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('[data-popover="workspace-admin-menu"]')) closeMenu();
  }

  onMount(() => {
    if (typeof document === 'undefined') return;
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  });
</script>

<svelte:window
  onresize={updateMenuPosition}
  onscroll={updateMenuPosition}
  onkeydown={(event) => {
    if (event.key === 'Escape') closeMenu();
  }}
/>

{#if enabled}
  <div class="relative -mb-px" data-popover="workspace-admin-menu">
    <button
      bind:this={buttonNode}
      type="button"
      class={`inline-flex min-h-10 items-center gap-1 border-b-2 px-0.5 py-2 text-sm transition ${
        active || open
          ? '[border-bottom-color:var(--color-accent)] font-bold text-[var(--color-accent)]'
          : '[border-bottom-color:transparent] font-bold text-[rgba(226,232,255,0.86)] hover:[border-bottom-color:rgba(99,102,241,0.88)] hover:text-[rgb(216,204,255)]'
      }`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={menuId}
      onclick={toggleMenu}
      onkeydown={onButtonKey}
    >
      Manage
      <ChevronDown class="h-3 w-3 text-[var(--color-accent-soft)]" />
    </button>

    {#if open}
      <div
        use:portal
        id={menuId}
        data-popover="workspace-admin-menu"
        role="menu"
        tabindex="-1"
        class="surface-card w-56 overflow-auto p-2 shadow-xl"
        style={menuStyle}
        onclick={(event) => event.stopPropagation()}
        onkeydown={onMenuKey}
      >
        {#if roleLabel}
          <div class="mb-1 border-b border-[var(--border-default)] px-3 py-2">
            <p class="text-sm font-semibold text-[var(--text-default)]">
              Workspace tools
            </p>
            <p class="text-xs text-[var(--text-subtle)]">{roleLabel}</p>
          </div>
        {/if}
        {#each items as item}
          <a
            role="menuitem"
            href={item.href}
            class="block rounded-[5px] px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-panel-muted)] hover:text-[var(--text-default)]"
            onclick={closeMenu}
          >
            {item.label}
          </a>
        {/each}
      </div>
    {/if}
  </div>
{/if}
