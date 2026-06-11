<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/stores';
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';

	export let data: {
		collections: Array<{ collectionId: string; name: string }>;
		viewer: { id: string; username: string | null; primaryCollection: string | null } | null;
	};

	const collections = data.collections ?? [];
	const viewer = data.viewer;
	const isAuthenticated = Boolean(viewer);
	const primaryCollectionId = viewer?.primaryCollection ?? null;
	const dashboardHref = primaryCollectionId ? `/${primaryCollectionId}/dashboard` : null;

	function loginHref(collectionId?: string) {
		const params = new URLSearchParams();
		if (collectionId) params.set('collectionId', collectionId);
		const redirect = browser ? `${$page.url.pathname}${$page.url.search}` : $page.url.pathname;
		params.set('redirectTo', redirect);
		return `/auth/discord?${params.toString()}`;
	}

	const heroPrimaryHref = dashboardHref ?? loginHref();
	const heroPrimaryLabel = isAuthenticated ? 'Open your dashboard' : 'Sign in with Discord';

	const featureHighlights = [
		{
			title: "Tournament Pick'Em",
			body: 'Track community templates that auto-score from uploaded match results.'
		},
		{
			title: 'Control Every Stage',
			body: 'Draft boards, bracket flows, and match logistics in one collection workspace.'
		},
		{
			title: 'League-Side Analytics',
			body: 'Surface collection stats, in-house records, and tournament snapshots together.'
		}
	];
</script>

<CollectionWorkspaceShell contentClass="space-y-8">
	<PageHeader
		title="League Tournament Workspace"
		description="Open a collection to manage dashboards, Pick'Ems, brackets, draft boards, and match imports from the same workspace."
	>
		{#snippet actions()}
			<a class="ui-button" href={heroPrimaryHref}>{heroPrimaryLabel}</a>
			<a class="ui-button ui-button--ghost" href="#collections">Browse collections</a>
		{/snippet}
	</PageHeader>

	<section class="grid gap-4 md:grid-cols-3">
		{#each featureHighlights as feature}
			<Panel title={feature.title} bodyClass="p-4">
				<p class="text-sm leading-6 text-[var(--text-muted)]">{feature.body}</p>
			</Panel>
		{/each}
	</section>

	<Panel
		title="Public Collections"
		description="Collections are the top-level workspaces for stats, drafts, brackets, uploads, and Pick'Ems."
	>
		{#if collections.length}
			<div id="collections" class="overflow-x-auto">
				<table class="ui-table">
					<thead>
						<tr>
							<th>Collection</th>
							<th>ID</th>
							<th class="w-40">Action</th>
						</tr>
					</thead>
					<tbody>
						{#each collections as collection}
							<tr>
								<td class="font-semibold text-[var(--text-default)]">{collection.name}</td>
								<td class="font-mono text-xs text-[var(--text-muted)]">
									{collection.collectionId}
								</td>
								<td>
									<a
										class="ui-button min-h-8 px-2.5 py-1.5"
										href={`/${collection.collectionId}/dashboard`}
									>
										Open dashboard
									</a>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState
				title="No public collections yet"
				description="Create or publish a collection to make it visible here."
			/>
		{/if}
	</Panel>
</CollectionWorkspaceShell>
