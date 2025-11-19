<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
	import { onMount } from 'svelte';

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
		template?: {
			autoCloseAt?: string | null;
			computationStatus?: 'open' | 'processing' | 'processed' | null;
			computationCompletedAt?: string | null;
			computationError?: string | null;
		};
	};

	const { data, children } = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments: TournamentInfo[];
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

	const collectionId = data.collection.collectionId;
	const collectionName = data.collection.name ?? collectionId;
	const tournaments = data.tournaments ?? [];
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;
	let showPickemsSettings = $state(false);
	let pickemsCloseOverride = $state<string | null | undefined>(undefined);
	let pickemsStatusOverride = $state<string | null | undefined>(undefined);
	let pickemsComputedAtOverride = $state<string | null | undefined>(undefined);
	let pickemsStatusErrorOverride = $state<string | null | undefined>(undefined);
	let lastPickemsMetaKey = '';
	let statusPollTimer: ReturnType<typeof setInterval> | null = null;

	const normalizeStatusValue = (value: string | null | undefined): 'open' | 'processing' | 'processed' => {
		if (value === 'processing') return 'processing';
		if (value === 'processed' || value === 'completed') return 'processed';
		return 'open';
	};

	function setLocalPickemsStatus(
		status: string,
		computedAt?: string | null,
		error?: string | null
	) {
		const normalized = normalizeStatusValue(status);
		pickemsStatusOverride = normalized;
		if (computedAt !== undefined) {
			pickemsComputedAtOverride = computedAt;
		}
		if (error !== undefined) {
			pickemsStatusErrorOverride = error;
		}
	}

	function stopPickemsStatusPolling() {
		if (statusPollTimer) {
			clearInterval(statusPollTimer);
			statusPollTimer = null;
		}
	}

	async function refreshPickemsStatus() {
		if (typeof window === 'undefined') return;
		const tournamentId = pickemsMeta?.tournamentId;
		if (!tournamentId) return;
		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(collectionId)}/pickems/status?tournamentId=${encodeURIComponent(tournamentId)}`,
				{ headers: { 'accept': 'application/json' } }
			);
			if (!response.ok) return;
			const body = await response.json().catch(() => ({}));
			const status = normalizeStatusValue(body?.data?.status ?? 'open');
			const completedAt = body?.data?.completedAt ?? null;
			const error = body?.data?.error ?? null;
			setLocalPickemsStatus(status, completedAt, error);
			if (typeof window !== 'undefined') {
				window.dispatchEvent(
					new CustomEvent('pickems:status-updated', {
						detail: {
							collectionId,
							tournamentId,
							status,
							computedAt: completedAt,
							error
						}
					})
				);
			}
			if (status !== 'processing') {
				stopPickemsStatusPolling();
			}
		} catch {
			// ignore polling errors
		}
	}

	function startPickemsStatusPolling() {
		if (typeof window === 'undefined') return;
		if (statusPollTimer) return;
		statusPollTimer = window.setInterval(() => {
			void refreshPickemsStatus();
		}, 5000);
		void refreshPickemsStatus();
	}

	const prefix = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}` : '';
	};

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
		const items = [
			{ href: toHref(), label: 'Overview' },
			{ href: toHref('/players'), label: 'Players' },
			{ href: toHref('/champions'), label: 'Champions' },
			{ href: toHref('/matches'), label: 'Matches' }
		];
		if (scope.startsWith('tournament:')) {
			items.push({ href: toHref('/pickems'), label: 'Pick Ems' });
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
					const baseStatus = normalizeStatusValue(pageData.template?.computationStatus ?? 'open');
					const effectiveStatus =
						pickemsStatusOverride !== undefined ? pickemsStatusOverride : baseStatus;
					const baseComputedAt = pageData.template?.computationCompletedAt ?? null;
					const effectiveComputedAt =
						pickemsComputedAtOverride !== undefined
							? pickemsComputedAtOverride
							: baseComputedAt;
					const baseError = pageData.template?.computationError ?? null;
					const effectiveError =
						pickemsStatusErrorOverride !== undefined
							? pickemsStatusErrorOverride
							: baseError;
					return {
						tournamentId: pageData.selectedTournamentId ?? null,
						tournamentName: pageData.selectedTournament?.name ?? null,
						closeAt: effectiveCloseAt,
						baseCloseAt,
						computationStatus: effectiveStatus,
						computationCompletedAt: effectiveComputedAt,
						computationError: effectiveError
					};
				})()
			: null
	);

	const pickemsMetaKey = $derived(
		isPickemsRoute()
			? (() => {
					const pageData = ($page.data ?? {}) as PickemsPageData;
					return `${pageData.selectedTournamentId ?? ''}|${pageData.template?.autoCloseAt ?? ''}|${pageData.template?.computationStatus ?? ''}|${pageData.template?.computationCompletedAt ?? ''}|${pageData.template?.computationError ?? ''}`;
				})()
			: null
	);

	$effect(() => {
		const key = pickemsMetaKey ?? '';
		if (key !== lastPickemsMetaKey) {
			pickemsCloseOverride = undefined;
			pickemsStatusOverride = undefined;
			pickemsComputedAtOverride = undefined;
			pickemsStatusErrorOverride = undefined;
			lastPickemsMetaKey = key;
		}
		if (!pickemsMeta) {
			showPickemsSettings = false;
		}
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const status = pickemsMeta?.computationStatus ?? 'open';
		if (status === 'processing') {
			startPickemsStatusPolling();
		} else {
			stopPickemsStatusPolling();
		}
	});

	onMount(() => {
		if (typeof window === 'undefined') return;
		const handler = (event: Event) => {
			const detail = (event as CustomEvent<{
				collectionId: string;
				tournamentId: string | null;
				status: string;
				computedAt?: string | null;
				error?: string | null;
			}>).detail;
			if (!detail) return;
			if (detail.collectionId !== collectionId) return;
			if (detail.tournamentId && detail.tournamentId !== (pickemsMeta?.tournamentId ?? null)) {
				return;
			}
			setLocalPickemsStatus(detail.status, detail.computedAt ?? null, detail.error ?? null);
		};
		window.addEventListener('pickems:status-updated', handler as EventListener);
		return () => {
			window.removeEventListener('pickems:status-updated', handler as EventListener);
			stopPickemsStatusPolling();
		};
	});

	const allScopeOption: ScopeOption = { value: 'all', label: 'All games' };
	const pickupsOption: ScopeOption = { value: 'pickups', label: 'Inhouses only' };

	// build scopes
	const inhouseScopes: ScopeOption[] = [];
	for (const tournament of tournaments) {
		for (const stage of tournament.stages ?? []) {
			const format = stage.format ?? '';
			if (format.startsWith('pickup') || format === 'round-robin') {
				const value = `inhouse:${tournament.tournamentId}:${stage.stageId}`;
				!inhouseScopes.some((o) => o.value === value) &&
					inhouseScopes.push({ value, label: stage.name });
			}
		}
	}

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

	type Item = { type: 'option'; value: string; label: string } | { type: 'group'; label: string };

	function buildScopeItems(): Item[] {
		const items: Item[] = [
			{ type: 'option', value: allScopeOption.value, label: allScopeOption.label },
			{ type: 'option', value: pickupsOption.value, label: pickupsOption.label }
		];
		if (inhouseScopes.length) {
			items.push({ type: 'group', label: 'Inhouses' });
			for (const o of inhouseScopes) items.push({ value: o.value, label: o.label, type: 'option' });
		}
		if (tournamentScopes.length) {
			items.push({ type: 'group', label: 'Tournaments' });
			for (const o of tournamentScopes)
				items.push({ value: o.value, label: o.label, type: 'option' });
		}
		return items;
	}

	let scopeOpen = $state(false);
	let scopeItems = $state<Item[]>(buildScopeItems());
	let activeIdx = $state(0);

	function labelForScope(v: string): string {
		for (const it of scopeItems) if (it.type === 'option' && it.value === v) return it.label;
		return allScopeOption.label;
	}
	function indexOfScope(v: string): number {
		let idx = scopeItems.findIndex((it) => it.type === 'option' && it.value === v);
		if (idx === -1) idx = scopeItems.findIndex((it) => it.type === 'option');
		return Math.max(idx, 0);
	}

	function openScope() {
		scopeItems = buildScopeItems();
		activeIdx = indexOfScope(currentScope());
		scopeOpen = true;
	}
	function closeScope() {
		scopeOpen = false;
	}

	function nextSelectable(from: number, dir: 1 | -1): number {
		const n = scopeItems.length;
		let i = from;
		for (let step = 0; step < n; step++) {
			i = (i + dir + n) % n;
			if (scopeItems[i]?.type === 'option') return i;
		}
		return from;
	}

	function onScopeButtonKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			openScope();
		}
	}

	function onScopeListKey(e: KeyboardEvent) {
		if (!scopeOpen) return;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			activeIdx = nextSelectable(activeIdx, 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			activeIdx = nextSelectable(activeIdx, -1);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			const it = scopeItems[activeIdx];
			if (it?.type === 'option') chooseScope(it.value);
		} else if (e.key === 'Escape' || e.key === 'Tab') {
			closeScope();
		}
	}

	function navigateToScope(selected: string) {
		const url = new URL($page.url);
		if (!selected || selected === 'all') url.searchParams.delete('scope');
		else url.searchParams.set('scope', selected);
		goto(`${url.pathname}${url.search}`, { replaceState: true, keepFocus: true, noScroll: true });
	}

	function chooseScope(value: string) {
		navigateToScope(value);
		closeScope();
	}

	// click-outside
	$effect(() => {
		function onDocPointer(e: PointerEvent) {
			const t = e.target as HTMLElement;
			if (!t.closest('[data-popover="scope"]')) closeScope();
		}
		document.addEventListener('pointerdown', onDocPointer);
		return () => document.removeEventListener('pointerdown', onDocPointer);
	});
</script>

<div class="dashboard-shell relative flex min-h-screen flex-col">
	<div
		class="absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.08),_transparent_55%)]"
	></div>

	<section class="mx-auto w-full max-w-[1400px] flex-1 space-y-10 px-6 py-10">
		<header
			class="relative z-[60] overflow-visible rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-5 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
		>
			<div class="relative z-10">
				<div class="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
					<div>
						<p class="text-xs font-semibold tracking-[0.45em] text-pink-300/70 uppercase">
							Collection Analytics
						</p>
						<h1 class="mt-1 text-3xl font-semibold tracking-tight text-slate-100">
							{collectionName} Dashboard
						</h1>
					</div>

					{#if isCollectionAdmin}
						<span
							class="rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-[0.3em] text-emerald-200 uppercase shadow-[0_0_18px_rgba(16,185,129,0.25)]"
						>
							Admin Mode
						</span>
					{/if}
				</div>

				<p class="mt-2 max-w-2xl text-sm text-slate-300">
					Explore aggregated data from Player to Champion-level grid breakdowns.
				</p>

				<!-- tabs + scope -->
				<div
					class="mt-6 flex flex-col gap-4 md:mt-6 md:flex-row md:items-center md:justify-between"
				>
					<nav class="flex flex-wrap items-center gap-2">
						{#each tabs() as tab}
							<a
								href={tab.href}
								class={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
									isActive(tab.href)
										? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_32px_rgba(236,72,153,0.25)]'
										: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
								}`}>{tab.label}</a
							>
						{/each}
					</nav>

					<div
						class="flex flex-wrap items-center gap-2 text-xs text-slate-400"
						data-popover="scope"
					>
						<span id="scope-label" class="font-semibold tracking-[0.3em] text-slate-400 uppercase"
							>View:</span
						>

						<div class="relative">
							<button
								id="scope-trigger"
								type="button"
								class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06]
           px-3 py-2 text-sm font-semibold text-slate-100 hover:border-white/20
           focus:border-pink-400/60 focus:outline-none"
								aria-haspopup="listbox"
								aria-expanded={scopeOpen}
								aria-controls="scope-listbox"
								aria-labelledby="scope-label scope-trigger"
								onclick={() => (scopeOpen ? closeScope() : openScope())}
								onkeydown={onScopeButtonKey}
							>
								{labelForScope(currentScope())}
								<span class="-mr-1 text-slate-400">▾</span>
							</button>

							{#if scopeOpen}
								<div
									id="scope-listbox"
									role="listbox"
									tabindex="0"
									onkeydown={onScopeListKey}
									aria-labelledby="scope-label"
									class="absolute right-0 z-[1300] mt-1 w-80 overflow-hidden rounded-xl
             border border-white/10 bg-slate-950 shadow-[0_24px_96px_rgba(0,0,0,0.60)] ring-1
             ring-white/8"
									aria-activedescendant={`scope-opt-${activeIdx}`}
								>
									{#each scopeItems as it, i}
										{#if it.type === 'group'}
											<div
												role="presentation"
												class="px-3 py-1.5 text-[11px] font-bold tracking-[0.2em] text-slate-400/85 uppercase"
											>
												{it.label}
											</div>
										{:else}
											<button
												id={`scope-opt-${i}`}
												role="option"
												type="button"
												aria-selected={currentScope() === it.value}
												class={`block w-full cursor-pointer px-3 py-2 text-left text-sm
                    ${i === activeIdx ? 'bg-white/[0.08] text-white' : 'text-slate-200 hover:bg-white/[0.06]'}
                    ${currentScope() === it.value ? 'font-semibold' : ''}`}
												onmouseenter={() => (activeIdx = i)}
												onclick={() => chooseScope(it.value)}
											>
												{it.label}
											</button>
										{/if}
									{/each}
								</div>
							{/if}
						</div>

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
			</div>

			<div
				class="pointer-events-none absolute inset-x-0 top-0 z-0 h-30 rounded-3xl bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_70%)]"
			></div>
		</header>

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
		computationStatus={pickemsMeta?.computationStatus ?? 'open'}
		computationCompletedAt={pickemsMeta?.computationCompletedAt ?? null}
		computationError={pickemsMeta?.computationError ?? null}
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
		onStatusChange={(status: string, computedAt: string | null = null) => {
			setLocalPickemsStatus(status, computedAt);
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
		background-color: rgba(2, 6, 23, 0.38); /* a bit darker than 0.25 */
		backdrop-filter: blur(10px);
		pointer-events: none;
		z-index: -1;
	}

	/* tone down the radial layer in the dashboard so it doesn't look brighter than draft/bracket */
	:global([data-video-bg='on'] .dashboard-shell > .radial-bg) {
		opacity: 0.55;
		backdrop-filter: blur(px);
	}

	/* translucent surfaces when the global video background is enabled */
	:global([data-video-bg='on'] .bg-slate-900\/40),
	:global([data-video-bg='on'] .bg-slate-900\/35),
	:global([data-video-bg='on'] .bg-slate-900\/30),
	:global([data-video-bg='on'] .bg-slate-950\/50),
	:global([data-video-bg='on'] .bg-slate-950\/95),
	:global([data-video-bg='on'] .bg-slate-950\/90) {
		background-color: rgba(15, 23, 42, 0.42) !important; /* slightly darker glass */
		backdrop-filter: blur(px);
	}

	/* make borders match the glass look */
	:global([data-video-bg='on'] .border-slate-900\/70),
	:global([data-video-bg='on'] .border-slate-900\/60),
	:global([data-video-bg='on'] .border-slate-900\/50) {
		border-color: rgba(255, 255, 255, 0.08) !important;
	}
</style>
