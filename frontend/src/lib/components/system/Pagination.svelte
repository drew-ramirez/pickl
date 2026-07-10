<script lang="ts">
  const props = $props<{
    page: number;
    totalPages: number;
    hrefFor: (page: number) => string;
    class?: string;
  }>();

  const page = $derived(Math.max(1, props.page ?? 1));
  const totalPages = $derived(Math.max(1, props.totalPages ?? 1));
  const hrefFor = $derived(props.hrefFor);
  const className = $derived(props.class ?? '');

  const pages = $derived(Array.from({ length: totalPages }, (_, i) => i + 1));

  function preventDisabledNavigation(event: MouseEvent) {
    event.preventDefault();
  }
</script>

{#if totalPages > 1}
  <nav
    class={`flex items-center justify-center gap-1 ${className}`}
    aria-label="Pagination"
  >
    <a
      href={hrefFor(Math.max(1, page - 1))}
      aria-disabled={page === 1}
      tabindex={page === 1 ? -1 : undefined}
      onclick={page === 1 ? preventDisabledNavigation : undefined}
      class="ui-button ui-button--secondary ui-button--xs"
    >
      &laquo;
    </a>

    {#each pages as p (p)}
      <a
        href={hrefFor(p)}
        aria-current={p === page ? 'page' : undefined}
        class="ui-button ui-button--secondary ui-button--xs"
      >
        {p}
      </a>
    {/each}

    <a
      href={hrefFor(Math.min(totalPages, page + 1))}
      aria-disabled={page >= totalPages}
      tabindex={page >= totalPages ? -1 : undefined}
      onclick={page >= totalPages ? preventDisabledNavigation : undefined}
      class="ui-button ui-button--secondary ui-button--xs"
    >
      &raquo;
    </a>
  </nav>
{/if}
