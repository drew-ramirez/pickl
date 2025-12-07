<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import type { ChampionDetail, ChampionAnalyticsEntry } from '$lib/server/stats-aggregator';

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

	const championColumns = $derived(
		championHeaders.map((h, i) => ({
			key: h.key,
			label: h.shortLabel,
			tooltip: h.tooltip,
			align: h.align,
			width: i === 0 ? '160px' : 'minmax(84px,1fr)',
			sticky: i === 0
		}))
	);

	const initialSort = { key: 'picks' as ChampionSortKey, direction: 'desc' as const };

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
		<SortableGrid
			rows={champions}
			columns={championColumns}
			accessors={championSortAccessors}
			initialSort={initialSort}
			rowKey={(row) => row.champion}
		>
			{#snippet cell({ row, column, value })}
				{#if column.key === 'champion'}
					<div class="flex min-w-0 items-center gap-2">
						<ChampionIcon
							champion={row.champion}
							class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
							imageClass="object-cover"
						/>
						<span class="truncate">{row.champion}</span>
					</div>
				{:else if column.key === 'banRate'}
					<span>{getBanRate(row.champion)}</span>
				{:else}
					<span>{value}</span>
				{/if}
			{/snippet}
		</SortableGrid>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No champion data yet.
		</div>
	{/if}
</section>
