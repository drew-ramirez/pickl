<script lang="ts">
  import type { Snippet } from 'svelte';

  type HeaderStatus =
    | string
    | {
        label: string;
        tone?: 'neutral' | 'success' | 'danger';
      };

  const props = $props<{
    title: string;
    description?: string | null;
    status?: HeaderStatus | null;
    featuredIconUrl?: string | null;
    featuredIconAlt?: string;
    actionsAlign?: 'start' | 'end';
    actions?: Snippet;
    toolbar?: Snippet;
    children?: Snippet;
    class?: string;
  }>();

  const title = $derived(props.title);
  const description = $derived(props.description ?? '');
  const status = $derived(props.status ?? null);
  const featuredIconUrl = $derived(props.featuredIconUrl ?? null);
  const featuredIconAlt = $derived(props.featuredIconAlt ?? `${title} icon`);
  const actionsAlign = $derived(props.actionsAlign ?? 'start');
  const actions = $derived(props.actions);
  const toolbar = $derived(props.toolbar);
  const children = $derived(props.children);
  const className = $derived(props.class ?? '');

  const statusLabel = $derived(
    typeof status === 'string' ? status : status?.label,
  );
  const statusTone = $derived(
    typeof status === 'string' ? 'neutral' : (status?.tone ?? 'neutral'),
  );
  const statusClass = $derived(
    statusTone === 'success'
      ? 'status-chip status-chip--success'
      : statusTone === 'danger'
        ? 'status-chip status-chip--danger'
        : 'status-chip',
  );
</script>

<header class={`ui-page-header ${className}`}>
  <div
    class={`flex flex-col gap-4 md:flex-row md:justify-between ${actionsAlign === 'end' ? 'md:items-end' : 'md:items-start'}`}
  >
    <div class="flex min-w-0 items-start gap-4">
      {#if featuredIconUrl}
        <img
          src={featuredIconUrl}
          alt={featuredIconAlt}
          class="h-12 w-12 shrink-0 rounded-lg border border-[rgba(156,106,255,0.38)] bg-[var(--surface-panel-muted)] object-cover shadow-[0_0_18px_rgba(156,106,255,0.18)]"
          loading="lazy"
          decoding="async"
        />
      {/if}

      <div class="min-w-0 space-y-2">
        <div class="flex flex-wrap items-center gap-3">
          <h1
            class="text-2xl font-semibold tracking-tight text-white md:text-3xl"
          >
            {title}
          </h1>
          {#if statusLabel}
            <span class={statusClass}>{statusLabel}</span>
          {/if}
        </div>
        {#if description}
          <p class="max-w-3xl text-sm leading-6 text-[var(--text-muted)]">
            {description}
          </p>
        {/if}
      </div>
    </div>

    {#if actions}
      <div class="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
        {@render actions()}
      </div>
    {/if}
  </div>

  {#if toolbar || children}
    <div class="mt-6">
      {#if toolbar}
        {@render toolbar()}
      {/if}
      {#if children}
        <div class={toolbar ? 'mt-4' : ''}>
          {@render children()}
        </div>
      {/if}
    </div>
  {/if}
</header>
