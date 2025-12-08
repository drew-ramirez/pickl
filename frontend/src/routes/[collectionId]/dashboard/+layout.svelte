<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import PageHero from '$lib/components/layout/PageHero.svelte';
	import ScopeDropdown, { type ScopeItem } from '$lib/components/layout/ScopeDropdown.svelte';
	import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
	import PillNav from '$lib/components/system/PillNav.svelte';
	import type { StatsPageData } from '$lib/server/stats-aggregator';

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
		const stages = latest.stages?.length ? latest.stages : [{ stageId: 'main', name: 'Main Stage' }];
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
				: defaultPickemsScope() ?? 'all';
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

	const inhouseScopes = $derived((() => {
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
	})());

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
			for (const o of tournamentScopes)
				items.push({ value: o.value, label: o.label, type: 'option' });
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

<div class="dashboard-shell relative flex min-h-screen flex-col">
	<div
		class="radial-bg absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.08),_transparent_55%)]"
	></div>

	<section class="mx-auto w-full max-w-[1400px] flex-1 space-y-10 px-6 py-10">
		{#if showHero}
			<PageHero
				eyebrow="Collection Analytics"
				title={`${collectionName} Dashboard`}
				subtitle="Explore aggregated data from Player to Champion-level grid breakdowns."
			>
				{#if isCollectionAdmin}
					{#snippet rightActions()}
						<span
							class="rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-[0.3em] text-emerald-200 uppercase shadow-[0_0_18px_rgba(16,185,129,0.25)]"
						>
							Admin Mode
						</span>
					{/snippet}
				{/if}

				<div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
					<nav class="flex flex-wrap items-center gap-2">
						<PillNav
							items={tabs().map((tab) => ({
								label: tab.label,
								href: tab.href,
								active: isActive(tab.href)
							}))}
						/>
					</nav>

					<div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
						<span class="font-semibold tracking-[0.3em] text-slate-400 uppercase">View:</span>

						<ScopeDropdown
							label="Scope"
							items={buildScopeItems()}
							value={currentScope()}
							on:select={({ detail }) => chooseScope(detail.value)}
						/>

						{#if pickemsMeta && isCollectionAdmin}
							<button
								type="button"
								class="inline-flex items-center justify-center rounded-full border border-slate-800 bg-slate-900/60 p-2 text-slate-300 transition hover:border-pink-500/50 hover:text-pink-200 focus-visible:ring-2 focus-visible:ring-pink-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 focus-visible:outline"
								aria-label="Configure Pick'Ems lock time"
								onclick={() => {
									if (pickemsMeta?.tournamentId) {
										showPickemsSettings = true;
									}
								}}
								disabled={!pickemsMeta?.tournamentId}
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									viewBox="0 0 100 100"
									class="h-4 w-4"
									fill="currentColor"
									aria-hidden="true"
								>
									<path
										d="M90,55L90,45L79.63,43.139L75.803,33.9L81.82,25.251L74.749,18.18L66.1,24.197L56.861,20.37L55,10L45,10L43.139,20.37L33.9,24.197L25.251,18.18L18.18,25.251L24.197,33.9L20.37,43.139L10,45L10,55L20.37,56.861L24.197,66.1L18.18,74.749L25.251,81.82L33.9,75.803L43.139,79.63L45,90L55,90L56.861,79.63L66.1,75.803L74.749,81.82L81.82,74.749L75.803,66.1L79.63,56.861L90,55ZM50,70C38.954,70,30,61.046,30,50C30,38.954,38.954,30,50,30S70,38.954,70,50C70,61.046,61.046,70,50,70Z"
									/>
								</svg>
							</button>
						{/if}
					</div>
				</div>
			</PageHero>
		{/if}

		<section>
			{@render children?.()}
		</section>
	</section>
</div>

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

<style>
	:global([data-video-bg='on'] .dashboard-shell) {
		background-color: transparent;
	}

	:global([data-video-bg='on'] .dashboard-shell)::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background-color: rgba(2, 6, 23, 0.38);
		backdrop-filter: blur(10px);
		pointer-events: none;
		z-index: -1;
	}

	/* tone down the radial layer so it doesn't look brighter than draft/bracket */
	:global([data-video-bg='on'] .dashboard-shell > .radial-bg) {
		opacity: 0.55;
		backdrop-filter: blur(8px);
	}

	/* translucent surfaces when the global video background is enabled */
	:global([data-video-bg='on'] .bg-slate-900\/40),
	:global([data-video-bg='on'] .bg-slate-900\/35),
	:global([data-video-bg='on'] .bg-slate-900\/30),
	:global([data-video-bg='on'] .bg-slate-950\/50),
	:global([data-video-bg='on'] .bg-slate-950\/95),
	:global([data-video-bg='on'] .bg-slate-950\/90) {
		background-color: rgba(15, 23, 42, 0.42) !important;
		backdrop-filter: blur(8px);
	}

	/* make borders match the glass look */
	:global([data-video-bg='on'] .border-slate-900\/70),
	:global([data-video-bg='on'] .border-slate-900\/60),
	:global([data-video-bg='on'] .border-slate-900\/50) {
		border-color: rgba(255, 255, 255, 0.08) !important;
	}
</style>
