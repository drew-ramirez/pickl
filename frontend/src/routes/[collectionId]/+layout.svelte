<script lang="ts">
	import { setContext } from 'svelte';
	import { collectionContextKey } from '$lib/stores/collections';
	import type { UserPickems } from '$lib/types/pickems';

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
			viewer?: {
				id: string;
				username: string;
				globalName: string | null;
				email: string | null;
				avatar: string | null;
				discriminator: string | null;
				collections: string[];
				pickems?: UserPickems;
			} | null;
			hasCollectionAccess?: boolean;
			assets: import('$lib/types/collection-assets').CollectionAssets;
		};
	}>();

	setContext(collectionContextKey, {
		id: data.collection.collectionId,
		name: data.collection.name,
		tournaments: data.tournaments,
		assets: data.assets
	});
</script>

{@render children?.()}
