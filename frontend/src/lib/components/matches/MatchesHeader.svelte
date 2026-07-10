<script lang="ts">
  import PageHeader from '$lib/components/layout/PageHeader.svelte';

  const props = $props<{
    total: number;
    title?: string;
    subtitle?: string;
  }>();

  const title = $derived(props.title ?? 'Matches');
</script>

<PageHeader {title} />
