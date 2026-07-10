<script lang="ts">
  import type { Snippet } from 'svelte';

  type Accent = 'neutral' | 'purple' | 'blue' | 'green' | 'red' | 'gold';

  const props = $props<{
    title?: string;
    description?: string | null;
    accent?: Accent;
    actions?: Snippet;
    children?: Snippet;
    class?: string;
    bodyClass?: string;
  }>();

  const title = $derived(props.title ?? '');
  const description = $derived(props.description ?? '');
  const accent = $derived(props.accent ?? 'purple');
  const actions = $derived(props.actions);
  const children = $derived(props.children);
  const className = $derived(props.class ?? '');
  const bodyClass = $derived(props.bodyClass ?? 'p-5');
  const accentColor = $derived(
    accent === 'blue'
      ? 'var(--color-info)'
      : accent === 'green'
        ? 'var(--color-success)'
        : accent === 'red'
          ? 'var(--color-danger)'
          : accent === 'gold'
            ? 'var(--color-warning)'
            : accent === 'neutral'
              ? 'rgba(205,211,248,0.72)'
              : 'var(--color-accent)',
  );
</script>

<section
  class={`ui-panel ${className}`}
  style={`--panel-accent:${accentColor}`}
>
  {#if title || description || actions}
    <header
      class="section-header flex flex-col gap-3 border-b border-[var(--border-default)] px-5 py-3.5 md:flex-row md:items-start md:justify-between"
    >
      <div>
        {#if title}
          <h2 class="text-sm font-semibold text-[var(--panel-accent)]">
            {title}
          </h2>
        {/if}
        {#if description}
          <p class="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
        {/if}
      </div>
      {#if actions}
        <div class="flex flex-wrap items-center gap-2">
          {@render actions()}
        </div>
      {/if}
    </header>
  {/if}

  <div class={bodyClass}>
    {@render children?.()}
  </div>
</section>

<style>
  .dashboard-panel {
    border-color: var(--border-default);
    background:
      var(--gradient-card),
      color-mix(in srgb, var(--surface-panel) 88%, transparent);
    box-shadow: var(--shadow-panel);
    backdrop-filter: blur(12px);
  }

  .dashboard-panel :global(.section-header) {
    border-bottom-color: var(--border-default);
    background: var(--gradient-section-header), var(--surface-panel-muted);
  }
</style>
