<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { tick, type Snippet } from 'svelte';

  const p = $props<{
    open: boolean;
    title: string;
    description?: string | null;
    onClose: () => void;
    children?: Snippet;
    actions?: Snippet;
    class?: string;
    initialFocus?: string;
  }>();

  const open = $derived(p.open);
  const title = $derived(p.title);
  const description = $derived(p.description ?? '');
  const onClose = $derived(p.onClose);
  const children = $derived(p.children);
  const actions = $derived(p.actions);
  const className = $derived(p.class ?? 'max-w-lg');
  const initialFocus = $derived(p.initialFocus ?? '');
  const modalId = $props.id();
  const titleId = `${modalId}-title`;
  const descriptionId = `${modalId}-description`;

  let dialogElement = $state.raw<HTMLElement | null>(null);
  let restoreFocusTo = $state.raw<HTMLElement | null>(null);

  const focusableSelector = [
    'button:not([disabled])',
    '[href]:not([aria-disabled="true"])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');

  $effect(() => {
    if (!open) return;

    restoreFocusTo =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    let cancelled = false;

    void tick().then(() => {
      if (cancelled || !dialogElement) return;
      const requested = initialFocus
        ? dialogElement.querySelector<HTMLElement>(initialFocus)
        : null;
      const target =
        requested ??
        dialogElement.querySelector<HTMLElement>('[autofocus]') ??
        dialogElement.querySelector<HTMLElement>(focusableSelector) ??
        dialogElement;
      target.focus();
    });

    return () => {
      cancelled = true;
      const target = restoreFocusTo;
      restoreFocusTo = null;
      if (target?.isConnected) {
        void tick().then(() => target.focus());
      }
    };
  });

  function handleBackdropClick(event: MouseEvent) {
    if (event.target === event.currentTarget) onClose();
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key !== 'Tab' || !dialogElement) return;
    const focusable = [
      ...dialogElement.querySelectorAll<HTMLElement>(focusableSelector),
    ];
    if (!focusable.length) {
      event.preventDefault();
      dialogElement.focus();
      return;
    }

    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-[2000] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
    role="presentation"
    onclick={handleBackdropClick}
  >
    <div
      class={`w-full rounded-[8px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] bg-gradient-to-b from-white/[0.045] to-[rgba(20,20,20,0.04)] shadow-[0_24px_80px_rgba(0,0,0,0.55)] ${className}`}
      bind:this={dialogElement}
      role="dialog"
      tabindex="-1"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
    >
      <header
        class="section-header flex items-start justify-between gap-4 border-b border-[var(--border-default)] px-5 py-4"
      >
        <div>
          <h2
            id={titleId}
            class="text-lg font-semibold text-[var(--color-accent)]"
          >
            {title}
          </h2>
          {#if description}
            <p id={descriptionId} class="mt-1 text-sm text-[var(--text-muted)]">
              {description}
            </p>
          {/if}
        </div>
        <button
          type="button"
          class="ui-button ui-button--ghost ui-button--icon ui-button--sm"
          onclick={onClose}
          aria-label="Close"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <div class="min-h-0 overflow-auto px-5 py-5">
        {@render children?.()}
      </div>

      {#if actions}
        <footer
          class="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-default)] bg-black/25 px-5 py-4"
        >
          {@render actions()}
        </footer>
      {/if}
    </div>
  </div>
{/if}
