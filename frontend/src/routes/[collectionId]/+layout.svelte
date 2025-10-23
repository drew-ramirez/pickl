<script lang="ts">
	import { setContext } from 'svelte';
	import { collectionContextKey } from '$lib/stores/collections';

	const { data, children } = $props<{ data: { collectionId: string } }>();

	setContext(collectionContextKey, data.collectionId);
</script>

{@render children?.()}
