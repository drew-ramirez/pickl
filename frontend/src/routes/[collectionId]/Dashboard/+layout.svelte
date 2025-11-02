<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';

	type StageInfo = { stageId: string; name: string; format?: string };
	type TournamentInfo = {
		tournamentId: string;
		name: string;
		stages: StageInfo[];
	};

	type ScopeOption = { value: string; label: string };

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

	const collectionName = data.collection.name ?? data.collection.collectionId;
	const tournaments = data.tournaments ?? [];
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	const prefix = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}` : '';
	};

	const dashboardBase = () => {
		const base = prefix();
		return base ? `${base}/Dashboard` : '/Dashboard';
	};

	const currentScope = () => $page.url.searchParams.get('scope') ?? 'all';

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
			{ href: toHref('/champions'), label: 'Champions' }
		];

		if (scope.startsWith('tournament:')) {
			items.push({ href: toHref('/pickems'), label: 'Pick Ems' });
		}

		return items;
	};

	const isActive = (href: string) => {
		const targetPath = href.split('?')[0];
		return $page.url.pathname === targetPath;
	};

	const allScopeOption: ScopeOption = { value: 'all', label: 'All games' };
	const pickupsOption: ScopeOption = { value: 'pickups', label: 'Inhouses only' };

	const inhouseScopes: ScopeOption[] = [];
	for (const tournament of tournaments) {
		for (const stage of tournament.stages ?? []) {
			const format = stage.format ?? '';
			if (format.startsWith('pickup') || format === 'round-robin') {
				const value = `inhouse:${tournament.tournamentId}:${stage.stageId}`;
				if (!inhouseScopes.some((option) => option.value === value)) {
					inhouseScopes.push({ value, label: stage.name });
				}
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

	const handleScopeChange = (event: Event) => {
		const selected = (event.target as HTMLSelectElement).value;
		const url = new URL($page.url);

		if (!selected || selected === 'all') {
			url.searchParams.delete('scope');
		} else {
			url.searchParams.set('scope', selected);
		}

		goto(`${url.pathname}${url.search}`, { replaceState: true, keepFocus: true, noScroll: true });
	};
</script>

<div class="relative overflow-hidden bg-slate-950">
	<div
		class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.08),_transparent_55%)]"
	></div>

	<section class="mx-auto w-full max-w-[1400px] space-y-10 px-6 py-10">
		<header
			class="relative overflow-hidden rounded-3xl border border-slate-900/70 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)] px-8 py-5 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur"
		>
			<div class="relative z-10">
				<!-- Top row: Title (left) + Admin badge (right) -->
				<div class="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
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
							class="inline-flex h-8 items-center rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 text-xs font-semibold uppercase tracking-[0.35em] text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]"
						>
							Admin Mode
						</span>
					{/if}
				</div>

				<p class="mt-2 max-w-2xl text-sm text-slate-300">
					Explore aggregated data from Player to Champion-level grid breakdowns.
				</p>

				<!-- Lower controls row: tabs (left) + scope select (right) -->
				<div class="mt-6 flex flex-col gap-4 md:mt-6 md:flex-row md:items-center md:justify-between">
					<nav class="flex flex-wrap items-center gap-2">
						{#each tabs() as tab}
							<a
								href={tab.href}
								class={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
									isActive(tab.href)
										? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_32px_rgba(236,72,153,0.25)]'
										: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
								}`}
							>
								{tab.label}
							</a>
						{/each}
					</nav>

					<div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
						<label
							class="font-semibold tracking-[0.3em] text-slate-400 uppercase"
							for="dashboard-scope"
						>
							View:
						</label>
						<select
							id="dashboard-scope"
							class="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
							value={currentScope()}
							onchange={handleScopeChange}
						>
							<option value={allScopeOption.value}>{allScopeOption.label}</option>
							<option value={pickupsOption.value}>{pickupsOption.label}</option>
							{#if inhouseScopes.length}
								<optgroup label="Inhouses">
									{#each inhouseScopes as option}
										<option value={option.value}>{option.label}</option>
									{/each}
								</optgroup>
							{/if}
							{#if tournamentScopes.length}
								<optgroup label="Tournaments">
									{#each tournamentScopes as option}
										<option value={option.value}>{option.label}</option>
									{/each}
								</optgroup>
							{/if}
						</select>
					</div>
				</div>
			</div>
			<div
				class="pointer-events-none absolute inset-x-0 top-0 z-0 h-30 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_70%)]"
			></div>
		</header>

		<section>
			{@render children?.()}
		</section>
	</section>
</div>
