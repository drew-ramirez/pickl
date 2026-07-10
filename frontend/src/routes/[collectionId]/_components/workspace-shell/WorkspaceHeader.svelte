<script lang="ts">
  import type { Snippet } from 'svelte';
  import PageHeader from '$lib/components/layout/PageHeader.svelte';

  const props = $props<{
    collectionName: string;
    toolbar?: Snippet;
  }>();

  const collectionName = $derived(props.collectionName);
  const toolbarSnippet = $derived(props.toolbar);
</script>

<PageHeader title={`${collectionName} Dashboard`}>
  {#snippet toolbar()}
    {@render toolbarSnippet?.()}
  {/snippet}
</PageHeader>
