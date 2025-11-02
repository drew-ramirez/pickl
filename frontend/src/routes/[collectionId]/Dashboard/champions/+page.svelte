<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { ChampionDetail, ChampionAnalyticsEntry } from '$lib/server/stats-aggregator';

	type SortDirection = 'asc' | 'desc';
	type ChampionSortKey =
		| 'champion'
		| 'picks'
		| 'bans'
		| 'presence'
		| 'banRate'
		| 'wins'
		| 'losses'
		| 'winRate'
		| 'kda'
		| 'averageGameTime'
		| 'csPerMin'
		| 'damagePerMin'
		| 'goldPerMin';

	type ChampionHeader = {
		key: ChampionSortKey;
		shortLabel: string;
		tooltip: string;
		align?: 'left' | 'right';
	};

	const props = $props<{
		data: {
			collectionId: string;
			champions: ChampionDetail[];
			championAnalytics: ChampionAnalyticsEntry[];
		};
	}>();

	const champions = $derived<ChampionDetail[]>(props.data?.champions ?? []);
	const analytics = $derived<ChampionAnalyticsEntry[]>(props.data?.championAnalytics ?? []);
	const analyticsByChampion = $derived<Map<string, ChampionAnalyticsEntry>>(
		new Map(analytics.map((entry) => [entry.champion, entry]))
	);

	let championSort = $state<{ key: ChampionSortKey; direction: SortDirection }>({
		key: 'presence',
		direction: 'desc'
	});

	const championHeaders: ChampionHeader[] = [
		{ key: 'champion', shortLabel: 'CHAMPION', tooltip: 'Champion name' },
		{ key: 'picks', shortLabel: 'PICKS', tooltip: 'Total games picked', align: 'right' },
		{ key: 'bans', shortLabel: 'BANS', tooltip: 'Total games banned', align: 'right' },
		{ key: 'presence', shortLabel: 'PRESESNCE', tooltip: 'Pick + ban rate', align: 'right' },
		{ key: 'banRate', shortLabel: 'BAN%', tooltip: 'Ban rate', align: 'right' },
		{ key: 'wins', shortLabel: 'WIN', tooltip: 'Wins', align: 'right' },
		{ key: 'losses', shortLabel: 'LOSS', tooltip: 'Losses', align: 'right' },
		{ key: 'winRate', shortLabel: 'WIN RATE', tooltip: 'Win rate', align: 'right' },
		{ key: 'kda', shortLabel: 'KDA', tooltip: 'K/D/A ratio', align: 'right' },
		{
			key: 'averageGameTime',
			shortLabel: 'AVG GAME TIME',
			tooltip: 'Average game length',
			align: 'right'
		},
		{ key: 'csPerMin', shortLabel: 'CS / MIN', tooltip: 'CS per minute', align: 'right' },
		{
			key: 'damagePerMin',
			shortLabel: 'DAMAGE / MIN',
			tooltip: 'Damage per minute',
			align: 'right'
		},
		{ key: 'goldPerMin', shortLabel: 'GOLD / MIN', tooltip: 'Gold per minute', align: 'right' }
	];

	// --- One-line template ---
	const NAME_COL = '160px'; // fixed champion column (adjust to taste)
	const FLEX_COL = 'minmax(84px,1fr)'; // all other columns share leftover space
	const colTemplate = $derived(
		championHeaders.map((_, i) => (i === 0 ? NAME_COL : FLEX_COL)).join(' ')
	);

	const isRight = (key: ChampionSortKey) =>
		(championHeaders.find((h) => h.key === key)?.align ?? 'left') === 'right';

	// Accessor map must exist before the derived list; otherwise SSR hits a TDZ when it evaluates sort().
	const championSortAccessors: Record<ChampionSortKey, (row: ChampionDetail) => number | string> = {
		champion: (row) => row.champion.toLowerCase(),
		picks: (row) => row.picks,
		bans: (row) => row.bans,
		presence: (row) => row.presenceValue,
		banRate: (row) => percentToNumber(getBanRate(row.champion)),
		wins: (row) => row.wins,
		losses: (row) => row.losses,
		winRate: (row) => percentToNumber(row.winRate),
		kda: (row) => parseKdaValue(row.kda),
		averageGameTime: (row) => durationToSeconds(row.averageGameTime),
		csPerMin: (row) => parseNumber(row.csPerMin),
		damagePerMin: (row) => parseNumber(row.damagePerMin),
		goldPerMin: (row) => parseNumber(row.goldPerMin)
	};

	const sortedChampions = $derived<ChampionDetail[]>(
		[...champions].sort((a, b) =>
			compareChampionRows(a, b, championSort.key, championSort.direction)
		)
	);

	function setChampionSort(key: ChampionSortKey) {
		if (championSort.key === key) {
			const nextDirection: SortDirection = championSort.direction === 'desc' ? 'asc' : 'desc';
			championSort = { ...championSort, direction: nextDirection };
			return;
		}
		championSort = { key, direction: 'desc' };
	}

	function compareChampionRows(
		a: ChampionDetail,
		b: ChampionDetail,
		key: ChampionSortKey,
		direction: SortDirection
	) {
		const valueA = championSortAccessors[key](a);
		const valueB = championSortAccessors[key](b);
		const order = direction === 'desc' ? -1 : 1;
		if (typeof valueA === 'string' && typeof valueB === 'string')
			return valueA.localeCompare(valueB) * order;
		return ((valueA as number) - (valueB as number)) * order;
	}

	function percentToNumber(value: string | null | undefined): number {
		if (!value) return 0;
		const parsed = Number.parseFloat(value.replace('%', '').trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}
	function parseNumber(value: string | number | null | undefined): number {
		if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
		if (!value) return 0;
		const parsed = Number.parseFloat(String(value).replace(/,/g, '').trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}
	function durationToSeconds(value: string | null | undefined): number {
		if (!value) return 0;
		const m = /^(\d+):(\d{2})$/.exec(value.trim());
		if (!m) return 0;
		return Number(m[1]) * 60 + Number(m[2]);
	}
	function parseKdaValue(value: string | null | undefined): number {
		if (!value) return 0;
		if (value.toLowerCase() === 'perfect') return Number.POSITIVE_INFINITY;
		return parseNumber(value);
	}
	function getBanRate(championName: string): string {
		return analyticsByChampion.get(championName)?.banRate ?? '--';
	}
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Champion Analytics</h2>
	</header>

	{#if champions.length}
		<div
			class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
		>
			<!-- vertical scroll area so sticky header works -->
			<div class="scrollbar-theme max-h-[82vh] overflow-auto">
				<!-- HEADER (solid bg, sticky) -->
				<div
					class="sticky top-0 z-20 bg-slate-950 text-xs tracking-wide text-slate-400 uppercase"
					style={`--cols:${colTemplate}`}
				>
					<div class="grid [grid-template-columns:var(--cols)]">
						{#each championHeaders as header, i}
							<div
								class={`px-4 py-3 ${isRight(header.key) ? 'text-right' : 'text-left'} ${header.key !== 'champion' ? 'tabular-nums' : ''} ${
									i === 0 ? 'sticky left-0 z-30 bg-slate-950' : ''
								}`}
							>
								<button
									type="button"
									class={`group inline-flex w-full items-center gap-1 text-xs font-semibold tracking-tight transition
                          ${isRight(header.key) ? 'justify-end' : 'justify-start'}
                          ${championSort.key === header.key ? 'text-slate-200' : 'hover:text-slate-200'}`}
									onclick={() => setChampionSort(header.key)}
									title={header.tooltip}
									aria-label={`Sort by ${header.tooltip}`}
								>
									<span class="whitespace-nowrap">{header.shortLabel}</span>
									<span class="inline-flex h-2.5 w-2.5 items-center justify-center">
										<svg
											class={`h-full w-full text-slate-300 transition-all
                              ${championSort.direction === 'desc' ? '' : 'rotate-180'}
                              ${championSort.key === header.key ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`}
											viewBox="0 0 12 12"
											aria-hidden="true"
										>
											<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
										</svg>
									</span>
								</button>
							</div>
						{/each}
					</div>
				</div>

				<!-- ROWS -->
				<div class="divide-y divide-slate-900/60 bg-slate-950/30" style={`--cols:${colTemplate}`}>
					{#each sortedChampions as c}
						<div class="grid [grid-template-columns:var(--cols)] transition hover:bg-slate-900/40">
							<!-- sticky first column with stronger bg + right border -->
							<div
								class="sticky left-0 z-10 border-r border-slate-900/70 bg-slate-950/90 px-3 py-2 text-left text-slate-200"
							>
								<div class="flex min-w-0 items-center gap-2">
									<ChampionIcon
										champion={c.champion}
										class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
										imageClass="object-cover"
									/>
									<span class="truncate">{c.champion}</span>
								</div>
							</div>

							<!-- numeric cells -->
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.picks}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.bans}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.presence}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{getBanRate(c.champion)}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.wins}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.losses}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.winRate}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.kda}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.averageGameTime}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.csPerMin}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.damagePerMin}
							</div>
							<div class="px-4 py-2 text-right whitespace-nowrap text-slate-300 tabular-nums">
								{c.goldPerMin}
							</div>
						</div>
					{/each}
				</div>
			</div>
		</div>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No champion data yet.
		</div>
	{/if}
</section>
