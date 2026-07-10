<script lang="ts">
  import type { Snippet } from 'svelte';

  const props = $props<{
    title?: string;
    description?: string | null;
    actions?: Snippet;
    class?: string;
  }>();

  const title = $derived(props.title ?? '');
  const description = $derived(props.description ?? '');
  const actions = $derived(props.actions);
  const className = $derived(props.class ?? '');
</script>

<div class={`ui-empty-state ${className}`}>
  {#if title}
    <h2 class="text-base font-semibold text-[var(--color-accent)]">{title}</h2>
  {/if}
  {#if description}
    <p
      class={title
        ? 'mt-2 text-sm text-[var(--text-muted)]'
        : 'text-sm text-[var(--text-muted)]'}
    >
      {description}
    </p>
  {/if}
  {#if actions}
    <div class="mt-4 flex justify-center gap-2">
      {@render actions()}
    </div>
  {/if}
</div>
