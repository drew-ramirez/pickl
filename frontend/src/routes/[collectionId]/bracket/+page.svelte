<script lang="ts">
	import BracketPage from './BracketPage.svelte';

	const { data } = $props();

	const bracketData = {
		collection: data.collection,
		tournaments: data.tournaments.map((t) => ({
			...t,
			updatedAt: t.updatedAt ? t.updatedAt.toISOString() : null
		})),
		viewer: data.viewer
			? { isCollectionAdmin: data.viewer.isCollectionAdmin ?? false }
			: undefined
	};
</script>

<BracketPage data={bracketData} />
