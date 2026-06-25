<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import ScopeDropdown, { type ScopeItem } from '$lib/components/layout/ScopeDropdown.svelte';
	import SettingsCog from '$lib/components/icons/SettingsCog.svelte';
	import TabNav from '$lib/components/system/TabNav.svelte';
	import type { StatsPageData } from '$lib/server/stats-aggregator';
	import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';

	type StageInfo = { stageId: string; name: string; format?: string };
	type TournamentInfo = {
		tournamentId: string;
		name: string;
		stages: StageInfo[];
	};

	type ScopeOption = { value: string; label: string };
	type PickemsPageData = {
		selectedTournamentId?: string | null;
		selectedTournament?: { name?: string | null };
		template?: { autoCloseAt?: string | null };
	};

	const { data, children } = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments: TournamentInfo[];
			stats: StatsPageData;
			pickupSeasons?: StatsPageData['pickupSeasons'];
			viewer: {
				id: string;
				username: string;
				globalName: string | null;
				email: string | null;
				avatar: string | null;
				collections: string[];
				discriminator: string | null;
				pickems?: unknown;
				isCollectionAdmin: boolean;
			} | null;
		};
	}>();

	const collectionName = data.collection.name ?? data.collection.collectionId;
	const tournaments = data.tournaments ?? [];
	const pickupSeasons = $derived(data.pickupSeasons ?? data.stats?.pickupSeasons ?? []);
	const viewer = $derived(($page.data as any)?.viewer ?? data.viewer ?? null);
	const isCollectionAdmin = $derived(Boolean(viewer?.isCollectionAdmin));

	let showPickemsSettings = $state(false);
	let pickemsCloseOverride = $state<string | null | undefined>(undefined);
	let lastPickemsMetaKey = '';

	const showHero = $derived(!$page.url.pathname.includes('/upload'));

	const prefix = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}` : '';
	};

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

	const currentScope = () => $page.url.searchParams.get('scope') ?? 'all';
	const isPickemsRoute = () => /\/pickems(\/|$)/.test($page.url.pathname);

	const toHref = (suffix = '', scopeOverride?: string) => {
		const base = dashboardBase();
		const path = suffix ? `${base}${suffix}` : base;
		const scope = scopeOverride ?? currentScope();
		if (!scope || scope === 'all') return path;

		const url = new URL(path, 'http://dummy');
		url.searchParams.set('scope', scope);
		return `${url.pathname}${url.search}`;
	};

	const tabs = () => {
		const scope = currentScope();
		const pickemsScope =
			scope.startsWith('tournament:') && scope.includes(':')
				? scope
				: (defaultPickemsScope() ?? 'all');
		const items = [
			{ href: toHref(), label: 'Overview' },
			{ href: toHref('/players'), label: 'Players' },
			{ href: toHref('/champions'), label: 'Champions' },
			{ href: toHref('/matches'), label: 'Matches' }
		];
		if (tournaments.length) {
			items.push({ href: toHref('/pickems', pickemsScope), label: 'Pick Ems' });
		}
		return items;
	};

	const isActive = (href: string) => {
		const targetPath = href.split('?')[0];
		const currentPath = $page.url.pathname;
		if (currentPath === targetPath) return true;
		if (targetPath.endsWith('/pickems')) {
			return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
		}
		return false;
	};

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
			for (const o of inhouseScopes) items.push({ value: o.value, label: o.label, type: 'option' });
		}
		if (tournamentScopes.length) {
			items.push({ type: 'group', label: 'Tournaments' });
			for (const o of tournamentScopes) {
				items.push({ value: o.value, label: o.label, type: 'option' });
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
</script>

<CollectionWorkspaceShell contentClass="space-y-8">
	{#if showHero}
		<PageHeader
			title={`${collectionName} Dashboard`}
			description="Explore aggregated data from player to champion-level analytics."
			status={isCollectionAdmin ? { label: 'Admin Mode', tone: 'success' } : null}
		>
			{#snippet toolbar()}
				<div class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
					<TabNav
						items={tabs().map((tab) => ({
							label: tab.label,
							href: tab.href,
							active: isActive(tab.href)
						}))}
						class="flex-1"
					/>

					<div class="flex flex-wrap items-center gap-2">
						<span class="text-sm font-medium text-[var(--text-muted)]">Season</span>
						<ScopeDropdown
							label="Season"
							items={buildScopeItems()}
							value={currentScope()}
							buttonClass="border-[var(--border-strong)] text-[var(--text-default)]"
							menuClass="border-[var(--border-default)] [&_div]:normal-case [&_div]:font-semibold [&_div]:text-[var(--text-subtle)] [&_button]:text-[var(--text-default)]"
							on:select={({ detail }) => chooseScope(detail.value)}
						/>

						{#if pickemsMeta && isCollectionAdmin}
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
				</div>
			{/snippet}
		</PageHeader>
	{/if}

	<section>
		{@render children?.()}
	</section>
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
