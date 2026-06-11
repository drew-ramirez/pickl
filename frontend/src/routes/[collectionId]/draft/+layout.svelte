<script lang="ts">
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';

	const { children } = $props();
</script>

<CollectionWorkspaceShell>
	{@render children?.()}
</CollectionWorkspaceShell>
