<script lang="ts">
	import { setContext } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import ScopeDropdown, { type ScopeItem } from '$lib/components/layout/ScopeDropdown.svelte';
	import SettingsCog from '$lib/components/icons/SettingsCog.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';
	import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
	import { collectionContextKey } from '$lib/stores/collections';

	type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';
	type StageInfo = { stageId: string; name: string; format?: string };
	type TournamentInfo = {
		tournamentId: string;
		name: string;
		stages: StageInfo[];
	};
	type ScopeOption = { value: string; label: string };
	type PickupSeason = { id: string; label?: string | null; games?: number };
	type PickemsPageData = {
		selectedTournamentId?: string | null;
		selectedTournament?: { name?: string | null };
		template?: { autoCloseAt?: string | null };
	};

	const { data, children } = $props<{
		data: {
			collection: {
				collectionId: string;
				name: string;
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
				capabilities?: {
					canManageMatches: boolean;
					canManageTournaments: boolean;
					canManagePickems: boolean;
					canManageCollectionMembers: boolean;
					canViewAdminLogs: boolean;
				};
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
	const capabilities = $derived(
		viewer?.capabilities ?? {
			canManageMatches: false,
			canManageTournaments: false,
			canManagePickems: false,
			canManageCollectionMembers: false,
			canViewAdminLogs: false
		}
	);
	const canUseAdminMenu = $derived(
		capabilities.canManageMatches ||
			capabilities.canManageTournaments ||
			capabilities.canManagePickems ||
			capabilities.canManageCollectionMembers ||
			capabilities.canViewAdminLogs
	);
	const pickupSeasons = $derived((($page.data as any)?.pickupSeasons ?? []) as PickupSeason[]);

	let showAdminMenu = $state(false);
	let showPickemsSettings = $state(false);
	let pickemsCloseOverride = $state<string | null | undefined>(undefined);
	let lastPickemsMetaKey = '';
	const adminMenuId = 'workspace-admin-menu';

	setContext(collectionContextKey, {
		id: data.collection.collectionId,
		name: data.collection.name,
		tournaments: data.tournaments,
		assets: data.assets
	});

	const prefix = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}` : '';
	};

	const currentScope = () => $page.url.searchParams.get('scope') ?? 'all';
	const isDashboardRoute = () => {
		const base = prefix();
		return Boolean(base) && $page.url.pathname.startsWith(`${base}/dashboard`);
	};
	const isPickemsRoute = () => /\/dashboard\/pickems(\/|$)/.test($page.url.pathname);

	function defaultPickemsScope(): string | null {
		if (!tournaments.length) return null;
		const latest = tournaments[0];
		const stages = latest.stages?.length
			? latest.stages
			: [{ stageId: 'main', name: 'Main Stage' }];
		const stageId = stages[0]?.stageId ?? 'main';
		return `tournament:${latest.tournamentId}:${stageId}`;
	}

	const dashboardBase = () => {
		const base = prefix();
		return base ? `${base}/dashboard` : '/dashboard';
	};

	const toHref = (suffix = '', scopeOverride?: string) => {
		const base = dashboardBase();
		const path = suffix ? `${base}${suffix}` : base;
		const scope = scopeOverride ?? currentScope();
		if (!scope || scope === 'all') return path;

		const url = new URL(path, 'http://dummy');
		url.searchParams.set('scope', scope);
		return `${url.pathname}${url.search}`;
	};

	const workspaceNavItems = () => {
		const scope = currentScope();
		const pickemsScope =
			scope.startsWith('tournament:') && scope.includes(':')
				? scope
				: (defaultPickemsScope() ?? 'all');
		const base = prefix();
		return [
			{ href: toHref(), label: 'Overview' },
			{ href: toHref('/players'), label: 'Players' },
			{ href: toHref('/champions'), label: 'Champions' },
			{ href: toHref('/matches'), label: 'Matches' },
			{ href: toHref('/pickems', pickemsScope), label: "Pick'Ems" },
			{ href: `${base}/draft`, label: 'Draft Board' },
			{ href: `${base}/bracket`, label: 'Bracket' }
		];
	};

	const isActive = (href: string) => {
		const targetPath = href.split('?')[0];
		const currentPath = $page.url.pathname;
		if (currentPath === targetPath) return true;
		if (targetPath.endsWith('/pickems') || targetPath.endsWith('/bracket')) {
			return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
		}
		return false;
	};

	const adminMenuItems = () => {
		const base = prefix();
		const items: Array<{ href: string; label: string }> = [];
		if (capabilities.canManageMatches) {
			items.push({ href: `${base}/upload/screenshot-import`, label: 'Upload Match Data' });
			items.push({ href: `${base}/upload/queue`, label: 'Parser Queue' });
		}
		if (capabilities.canManageCollectionMembers) {
			items.push({ href: `${base}/admin/members`, label: 'Members' });
		}
		if (capabilities.canViewAdminLogs) {
			items.push({ href: `${base}/admin/logs`, label: 'Admin Logs' });
		}
		return items;
	};

	const isAdminNavActive = () => {
		const base = prefix();
		const currentPath = $page.url.pathname;
		return (
			(Boolean(base) && currentPath.startsWith(`${base}/upload`)) ||
			(Boolean(base) && currentPath.startsWith(`${base}/admin`))
		);
	};

	function toggleAdminMenu(event: MouseEvent) {
		event.stopPropagation();
		showAdminMenu = !showAdminMenu;
	}

	function closeAdminMenu() {
		showAdminMenu = false;
	}

	function onAdminMenuButtonKey(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			showAdminMenu = true;
		} else if (event.key === 'Escape') {
			event.preventDefault();
			closeAdminMenu();
		}
	}

	const allScopeOption: ScopeOption = { value: 'all', label: 'All Games' };
	const inhouseOnlyOption: ScopeOption = { value: 'inhouse-only', label: 'All Customs' };

	const inhouseScopes = $derived(
		(() => {
			const list: ScopeOption[] = [];
			const addInhouse = (value: string, label: string) => {
				if (!list.some((o) => o.value === value)) list.push({ value, label });
			};

			for (const season of pickupSeasons ?? []) {
				const value = `inhouse:${season.id}`;
				addInhouse(value, season.label ?? season.id);
			}

			for (const tournament of tournaments) {
				for (const stage of tournament.stages ?? []) {
					const format = stage.format ?? '';
					if (format.startsWith('pickup') || format === 'round-robin') {
						const value = `inhouse:${tournament.tournamentId}:${stage.stageId}`;
						addInhouse(value, stage.name);
					}
				}
			}

			return list;
		})()
	);

	const tournamentScopes: ScopeOption[] = [];
	for (const tournament of tournaments) {
		const stages = tournament.stages?.length
			? tournament.stages
			: [{ stageId: 'main', name: 'Main Stage' }];
		for (const stage of stages) {
			const value = `tournament:${tournament.tournamentId}:${stage.stageId}`;
			tournamentScopes.push({ value, label: `${tournament.name} - ${stage.name}` });
		}
	}

	function buildScopeItems(): ScopeItem[] {
		const items: ScopeItem[] = [
			{ type: 'option', value: allScopeOption.value, label: allScopeOption.label },
			{ type: 'option', value: inhouseOnlyOption.value, label: inhouseOnlyOption.label }
		];
		if (inhouseScopes.length) {
			items.push({ type: 'group', label: 'Customs' });
			for (const option of inhouseScopes) {
				items.push({ value: option.value, label: option.label, type: 'option' });
			}
		}
		if (tournamentScopes.length) {
			items.push({ type: 'group', label: 'Tournaments' });
			for (const option of tournamentScopes) {
				items.push({ value: option.value, label: option.label, type: 'option' });
			}
		}
		return items;
	}

	function navigateToScope(selected: string) {
		const url = new URL($page.url);
		if (!selected || selected === 'all') url.searchParams.delete('scope');
		else url.searchParams.set('scope', selected);
		goto(`${url.pathname}${url.search}`, { replaceState: true, keepFocus: true, noScroll: true });
	}

	function chooseScope(value: string) {
		navigateToScope(value);
	}

	const pickemsMeta = $derived(
		isPickemsRoute()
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
		isPickemsRoute()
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

<svelte:window
	onclick={closeAdminMenu}
	onkeydown={(event) => {
		if (event.key === 'Escape') closeAdminMenu();
	}}
/>

<CollectionWorkspaceShell contentClass="space-y-8">
	<PageHeader
		title={`${collectionName} Dashboard`}
		description="Explore aggregated data across customs and tournaments."
		status={collectionRole ? { label: collectionRole, tone: 'success' } : null}
	>
		{#snippet toolbar()}
			<div
				class="flex min-h-12 flex-wrap items-end gap-x-6 gap-y-3 border-b border-[var(--border-default)]"
			>
				<TabNav
					items={workspaceNavItems().map((tab) => ({
						label: tab.label,
						href: tab.href,
						active: isActive(tab.href)
					}))}
				/>

				{#if canUseAdminMenu}
					<div class="relative -mb-px">
						<button
							type="button"
							class={`inline-flex min-h-10 items-center gap-1 border-b-2 px-0.5 py-2 text-sm transition ${
								isAdminNavActive() || showAdminMenu
									? 'border-[var(--color-accent)] font-semibold text-[var(--text-default)]'
									: 'border-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-default)]'
							}`}
							aria-haspopup="menu"
							aria-expanded={showAdminMenu}
							aria-controls={adminMenuId}
							onclick={toggleAdminMenu}
							onkeydown={onAdminMenuButtonKey}
						>
							Admin
							<span aria-hidden="true" class="text-[10px]">v</span>
						</button>

						{#if showAdminMenu}
							<div
								id={adminMenuId}
								role="menu"
								tabindex="-1"
								class="surface-card absolute right-0 z-[2100] mt-2 w-56 p-2 shadow-xl"
								onclick={(event) => event.stopPropagation()}
								onkeydown={(event) => {
									if (event.key === 'Escape') {
										event.preventDefault();
										closeAdminMenu();
									}
								}}
							>
								{#each adminMenuItems() as item}
									<a
										role="menuitem"
										href={item.href}
										class="block rounded-[5px] px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-panel-muted)] hover:text-[var(--text-default)]"
										onclick={closeAdminMenu}
									>
										{item.label}
									</a>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				{#if isDashboardRoute()}
					<div class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 pb-2">
						<span class="text-sm font-medium text-[var(--text-muted)]">Season</span>
						<ScopeDropdown
							label="Season"
							items={buildScopeItems()}
							value={currentScope()}
							buttonClass="border-[var(--border-strong)] text-[var(--text-default)]"
							menuClass="border-[var(--border-default)] [&_div]:normal-case [&_div]:font-semibold [&_div]:text-[var(--text-subtle)] [&_button]:text-[var(--text-default)]"
							on:select={({ detail }) => chooseScope(detail.value)}
						/>

						{#if pickemsMeta && capabilities.canManagePickems}
							<button
								type="button"
								class="ui-button gap-2"
								aria-label="Pick'Ems settings"
								onclick={() => {
									if (pickemsMeta?.tournamentId) {
										showPickemsSettings = true;
									}
								}}
								disabled={!pickemsMeta?.tournamentId}
							>
								<SettingsCog class="h-3.5 w-3.5" />
								Settings
							</button>
						{/if}
					</div>
				{/if}
			</div>
		{/snippet}
	</PageHeader>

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
