<script lang="ts">
	import { setContext } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';
	import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
	import { collectionContextKey } from '$lib/stores/collections';
	import DashboardScopeToolbar from './_components/workspace-shell/DashboardScopeToolbar.svelte';
	import WorkspaceAdminMenu from './_components/workspace-shell/WorkspaceAdminMenu.svelte';
	import WorkspaceHeader from './_components/workspace-shell/WorkspaceHeader.svelte';
	import {
		DEFAULT_WORKSPACE_CAPABILITIES,
		buildAdminMenuItems,
		buildInhouseScopes,
		buildScopeItems,
		buildTournamentScopes,
		buildWorkspaceNavItems,
		canUseAdminMenu,
		getCollectionPrefix,
		getCurrentScope,
		isAdminNavActive,
		isDashboardPath,
		isPickemsPath,
		isWorkspaceNavActive,
		type CollectionRole,
		type PickemsPageData,
		type PickupSeason,
		type TournamentInfo,
		type WorkspaceCapabilities
	} from './_components/workspace-shell/workspace-shell-helpers';

	const { data, children } = $props<{
		data: {
			collection: {
				collectionId: string;
				name: string;
				collectionTheme?: import('$lib/types/collection-theme').CollectionTheme | null;
			};
			tournaments: TournamentInfo[];
			viewer?: {
				id: string;
				username: string;
				globalName: string | null;
				email: string | null;
				avatar: string | null;
				discriminator: string | null;
				collections: string[];
				isCollectionAdmin?: boolean;
				collectionRole?: CollectionRole | null;
				capabilities?: WorkspaceCapabilities;
			} | null;
			hasCollectionAccess?: boolean;
			isCollectionAdmin?: boolean;
			assets: import('$lib/types/collection-assets').CollectionAssets;
		};
	}>();

	const collectionName = data.collection.name ?? data.collection.collectionId;
	const tournaments = data.tournaments ?? [];
	const viewer = $derived(($page.data as any)?.viewer ?? data.viewer ?? null);
	const collectionRole = $derived((viewer?.collectionRole ?? null) as CollectionRole | null);
	const capabilities = $derived(viewer?.capabilities ?? DEFAULT_WORKSPACE_CAPABILITIES);
	const pickupSeasons = $derived((($page.data as any)?.pickupSeasons ?? []) as PickupSeason[]);

	let showPickemsSettings = $state(false);
	let pickemsCloseOverride = $state<string | null | undefined>(undefined);
	let lastPickemsMetaKey = '';

	setContext(collectionContextKey, {
		id: data.collection.collectionId,
		name: data.collection.name,
		tournaments: data.tournaments,
		assets: data.assets,
		collectionTheme: data.collection.collectionTheme ?? null
	});

	const prefix = $derived(getCollectionPrefix($page.params.collectionId));
	const currentScope = $derived(getCurrentScope($page.url.searchParams));
	const isDashboardRoute = $derived(isDashboardPath($page.url.pathname, prefix));
	const isPickemsRoute = $derived(isPickemsPath($page.url.pathname));
	const workspaceNavItems = $derived(
		buildWorkspaceNavItems(prefix, currentScope, tournaments).map((tab) => ({
			label: tab.label,
			href: tab.href,
			active: isWorkspaceNavActive(tab.href, $page.url.pathname)
		}))
	);
	const showAdminMenu = $derived(canUseAdminMenu(capabilities));
	const adminMenuItems = $derived(buildAdminMenuItems(prefix, capabilities));
	const isAdminMenuActive = $derived(isAdminNavActive(prefix, $page.url.pathname));
	const inhouseScopes = $derived(buildInhouseScopes(tournaments, pickupSeasons));
	const tournamentScopes = $derived(buildTournamentScopes(tournaments));
	const scopeItems = $derived(buildScopeItems(inhouseScopes, tournamentScopes));

	function navigateToScope(selected: string) {
		const url = new URL($page.url);
		if (!selected || selected === 'all') url.searchParams.delete('scope');
		else url.searchParams.set('scope', selected);
		goto(`${url.pathname}${url.search}`, { replaceState: true, keepFocus: true, noScroll: true });
	}

	const pickemsMeta = $derived(
		isPickemsRoute
			? (() => {
					const pageData = ($page.data ?? {}) as PickemsPageData;
					const baseCloseAt = pageData.template?.autoCloseAt ?? null;
					const effectiveCloseAt =
						pickemsCloseOverride !== undefined ? pickemsCloseOverride : baseCloseAt;
					return {
						tournamentId: pageData.selectedTournamentId ?? null,
						tournamentName: pageData.selectedTournament?.name ?? null,
						closeAt: effectiveCloseAt,
						baseCloseAt
					};
				})()
			: null
	);

	const pickemsMetaKey = $derived(
		isPickemsRoute
			? (() => {
					const pageData = ($page.data ?? {}) as PickemsPageData;
					return `${pageData.selectedTournamentId ?? ''}|${pageData.template?.autoCloseAt ?? ''}`;
				})()
			: null
	);

	$effect(() => {
		const key = pickemsMetaKey ?? '';
		if (key !== lastPickemsMetaKey) {
			pickemsCloseOverride = undefined;
			lastPickemsMetaKey = key;
		}
		if (!pickemsMeta) {
			showPickemsSettings = false;
		}
	});
</script>

<CollectionWorkspaceShell
	contentClass="space-y-8"
	collectionTheme={data.collection.collectionTheme ?? null}
>
	<WorkspaceHeader {collectionName} {collectionRole}>
		{#snippet toolbar()}
			<div
				class="flex min-h-12 flex-wrap items-end gap-x-6 gap-y-3 border-b border-[var(--border-default)]"
			>
				<TabNav items={workspaceNavItems} />

				<WorkspaceAdminMenu
					items={adminMenuItems}
					active={isAdminMenuActive}
					enabled={showAdminMenu}
				/>

				{#if isDashboardRoute}
					<DashboardScopeToolbar
						{scopeItems}
						{currentScope}
						{pickemsMeta}
						canManagePickems={capabilities.canManagePickems}
						onChooseScope={navigateToScope}
						onOpenPickemsSettings={() => {
							showPickemsSettings = true;
						}}
					/>
				{/if}
			</div>
		{/snippet}
	</WorkspaceHeader>

	{@render children?.()}
</CollectionWorkspaceShell>

{#if pickemsMeta}
	<PickemsSettingsModal
		open={showPickemsSettings}
		collectionId={data.collection.collectionId}
		tournamentId={pickemsMeta?.tournamentId ?? null}
		tournamentName={pickemsMeta?.tournamentName ?? null}
		currentCloseAt={pickemsMeta?.closeAt ?? null}
		onClose={() => {
			showPickemsSettings = false;
		}}
		onComplete={(next: string | null) => {
			pickemsCloseOverride = next;
			if (typeof window !== 'undefined') {
				window.dispatchEvent(
					new CustomEvent<{ autoCloseAt: string | null }>('pickems:settings-updated', {
						detail: { autoCloseAt: next }
					})
				);
			}
		}}
	/>
{/if}
