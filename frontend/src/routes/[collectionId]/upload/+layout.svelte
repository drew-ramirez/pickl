<script lang="ts">
	import { page } from '$app/stores';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';

	const { children } = $props();

	const currentPath = $derived($page.url.pathname);
	const collectionId = $derived($page.params.collectionId ?? '');

	const links = $derived([
		{
			href: `/${collectionId}/upload/screenshot-import`,
			label: 'Screenshot Import'
		},
		{
			href: `/${collectionId}/upload/queue`,
			label: 'Parser Queue'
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

<section class="space-y-8">
	<PageHeader
		title="Upload"
		description="Screenshot import and match editing tools for this collection."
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
</section>
