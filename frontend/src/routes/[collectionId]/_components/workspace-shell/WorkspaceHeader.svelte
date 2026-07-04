<script lang="ts">
	import type { Snippet } from 'svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import type { CollectionRole } from './workspace-shell-helpers';

	const props = $props<{
		collectionName: string;
		collectionRole: CollectionRole | null;
		toolbar?: Snippet;
	}>();

	const collectionName = $derived(props.collectionName);
	const collectionRole = $derived(props.collectionRole);
	const toolbar = $derived(props.toolbar);
</script>

<PageHeader
	title={`${collectionName} Dashboard`}
	description="Explore aggregated data across customs and tournaments."
	status={collectionRole ? { label: collectionRole, tone: 'success' } : null}
>
	{#snippet toolbar()}
		{@render toolbar?.()}
	{/snippet}
</PageHeader>
