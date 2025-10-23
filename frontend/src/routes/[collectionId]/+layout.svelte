<script lang="ts">
	import { setContext } from 'svelte';
	import { collectionContextKey } from '$lib/stores/collections';

	const { data, children } = $props<{
		data: {
			collection: {
				collectionId: string;
				name: string;
			};
			tournaments: Array<{
				tournamentId: string;
				name: string;
				stages: Array<{ stageId: string; name: string; format?: string }>;
			}>;
		};
	}>();

	setContext(collectionContextKey, {
		id: data.collection.collectionId,
		name: data.collection.name,
		tournaments: data.tournaments
	});
</script>

{@render children?.()}
