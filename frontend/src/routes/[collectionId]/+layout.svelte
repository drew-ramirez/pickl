<script lang="ts">
	import { setContext } from 'svelte';
	import { collectionContextKey } from '$lib/stores/collections';

	const { data, children } = $props<{
		data: {
			collection: {
				collectionId: string;
				name: string;
			};
		};
	}>();

	setContext(collectionContextKey, {
		id: data.collection.collectionId,
		name: data.collection.name
	});
</script>

{@render children?.()}
