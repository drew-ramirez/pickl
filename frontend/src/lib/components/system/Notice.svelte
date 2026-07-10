<script lang="ts">
  import type { Snippet } from 'svelte';

  export type NoticeTone =
    | 'neutral'
    | 'info'
    | 'success'
    | 'warning'
    | 'danger';

  const props = $props<{
    tone?: NoticeTone;
    title?: string | null;
    role?: 'alert' | 'status' | 'note';
    content?: Snippet;
    children?: Snippet;
    actions?: Snippet;
    class?: string;
  }>();

  const tone = $derived(props.tone ?? 'info');
  const title = $derived(props.title ?? null);
  const body = $derived(props.content ?? props.children);
  const actions = $derived(props.actions);
  const className = $derived(props.class ?? '');
</script>

<div
  class={`notice notice--${tone} ${actions ? 'notice--with-actions' : ''} ${className}`}
  role={props.role}
>
  <div class="notice__content">
    {#if title}
      <p class="notice__title">{title}</p>
    {/if}
    {#if body}
      <div class="notice__body">{@render body()}</div>
    {/if}
  </div>

  {#if actions}
    <div class="notice__actions">{@render actions()}</div>
  {/if}
</div>

<style>
  .notice {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--surface-panel-muted) 88%, transparent);
    padding: 0.75rem 1rem;
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .notice--with-actions {
    justify-content: space-between;
  }

  .notice--info {
    border-color: var(--status-info-border);
    background: var(--status-info-bg);
    color: var(--status-info-text);
  }

  .notice--success {
    border-color: var(--status-success-border);
    background: var(--status-success-bg);
    color: var(--status-success-text);
  }

  .notice--warning {
    border-color: var(--status-warning-border);
    background: var(--status-warning-bg);
    color: var(--status-warning-text);
  }

  .notice--danger {
    border-color: var(--status-danger-border);
    background: var(--status-danger-bg);
    color: var(--status-danger-text);
  }

  .notice__content {
    min-width: 0;
  }

  .notice__title {
    color: currentColor;
    font-weight: 750;
  }

  .notice__body :global(p + p) {
    margin-top: 0.25rem;
  }

  .notice__actions {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  @media (max-width: 40rem) {
    .notice--with-actions {
      flex-direction: column;
    }
  }
</style>
