<script lang="ts">
	import { page } from '$app/stores';
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';

	const { children } = $props();

	const currentPath = $derived($page.url.pathname);
	const collectionId = $derived($page.params.collectionId ?? '');
	const isCollectionAdmin = $derived(($page.data as any)?.viewer?.isCollectionAdmin ?? false);

	const links = $derived([
		{
			href: `/${collectionId}/upload/screenshot-import`,
			label: 'Screenshot Import'
		},
		{
			href: `/${collectionId}/upload/edit`,
			label: 'Edit'
		},
		{
			href: `/${collectionId}/upload/manual-entry`,
			label: 'Manual Entry',
			disabled: true
		}
	]);

	function isActive(href: string) {
		return currentPath.startsWith(href);
	}
</script>

<CollectionWorkspaceShell contentClass="space-y-8">
	<PageHeader
		title="Upload"
		description="Screenshot import and match editing tools for this collection."
		status={isCollectionAdmin ? { label: 'Admin mode', tone: 'success' } : null}
	>
		{#snippet toolbar()}
			<TabNav
				items={links.map((link) => ({
					label: `${link.label}${link.disabled ? ' (soon)' : ''}`,
					href: link.href,
					active: isActive(link.href),
					disabled: link.disabled
				}))}
			/>
		{/snippet}
	</PageHeader>

	{@render children?.()}
</CollectionWorkspaceShell>
