<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { ChampionDetail, ChampionAnalyticsEntry } from '$lib/server/stats-aggregator';

	type SortDirection = 'asc' | 'desc';
	type ChampionSortKey =
		| 'champion'
		| 'picks'
		| 'bans'
		| 'presence'
		| 'wins'
		| 'losses'
		| 'winRate'
		| 'kda'
		| 'averageGameTime'
		| 'csPerMin'
		| 'damagePerMin'
		| 'goldPerMin';

	interface ChampionHeader {
		key: ChampionSortKey;
		shortLabel: string;
		tooltip: string;
		align?: 'left' | 'right';
	}

const props = $props<{
	data: {
		collectionId: string;
		champions: ChampionDetail[];
		championAnalytics: ChampionAnalyticsEntry[];
		isTournamentScope: boolean;
	};
}>();

const champions = $derived<ChampionDetail[]>(props.data?.champions ?? []);
const analytics = $derived<ChampionAnalyticsEntry[]>(props.data?.championAnalytics ?? []);

	let championSort = $state<{ key: ChampionSortKey; direction: SortDirection }>({
		key: 'presence',
		direction: 'desc'
	});

	const championHeaders = [
		{ key: 'champion', shortLabel: 'CHAMP', tooltip: 'Champion name' },
		{ key: 'picks', shortLabel: 'PCKS', tooltip: 'Total games champion was picked', align: 'right' },
		{ key: 'bans', shortLabel: 'BANS', tooltip: 'Total games champion was banned', align: 'right' },
		{
			key: 'presence',
			shortLabel: 'PRS%',
			tooltip: 'Pick plus ban rate as a percentage',
			align: 'right'
		},
		{ key: 'wins', shortLabel: 'W', tooltip: 'Number of wins recorded', align: 'right' },
		{ key: 'losses', shortLabel: 'L', tooltip: 'Number of losses recorded', align: 'right' },
		{ key: 'winRate', shortLabel: 'WR%', tooltip: 'Win rate percentage', align: 'right' },
		{
			key: 'kda',
			shortLabel: 'KDA',
			tooltip: 'Average kills/deaths/assists ratio',
			align: 'right'
		},
		{
			key: 'averageGameTime',
			shortLabel: 'AVG GT',
			tooltip: 'Average game length when picked',
			align: 'right'
		},
		{ key: 'csPerMin', shortLabel: 'CS/M', tooltip: 'Creep score per minute', align: 'right' },
		{
			key: 'damagePerMin',
			shortLabel: 'DMG/M',
			tooltip: 'Damage to champions per minute',
			align: 'right'
		},
		{ key: 'goldPerMin', shortLabel: 'G/M', tooltip: 'Gold earned per minute', align: 'right' }
	] satisfies ChampionHeader[];

const sortedChampions = $derived<ChampionDetail[]>(
	[...champions].sort((a, b) => compareChampionRows(a, b, championSort.key, championSort.direction))
);

	interface BanRateLeader extends ChampionAnalyticsEntry {
		bans: number;
	}

const banRateLeaders = $derived<BanRateLeader[]>(
	(() => {
		const banCounts = new Map(champions.map((detail) => [detail.champion, detail.bans]));

		return analytics
			.slice()
			.sort((a, b) => percentToNumber(b.banRate) - percentToNumber(a.banRate))
			.filter((entry) => percentToNumber(entry.banRate) > 0)
			.slice(0, 10)
			.map((entry) => ({
				...entry,
				bans: banCounts.get(entry.champion) ?? 0
			}));
	})()
);

	const championSortAccessors: Record<ChampionSortKey, (row: ChampionDetail) => number | string> = {
		champion: (row) => row.champion.toLowerCase(),
		picks: (row) => row.picks,
		bans: (row) => row.bans,
		presence: (row) => row.presenceValue,
		wins: (row) => row.wins,
		losses: (row) => row.losses,
		winRate: (row) => percentToNumber(row.winRate),
		kda: (row) => parseKdaValue(row.kda),
		averageGameTime: (row) => durationToSeconds(row.averageGameTime),
		csPerMin: (row) => parseNumber(row.csPerMin),
		damagePerMin: (row) => parseNumber(row.damagePerMin),
		goldPerMin: (row) => parseNumber(row.goldPerMin)
	};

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

		if (typeof valueA === 'string' && typeof valueB === 'string') {
			return valueA.localeCompare(valueB) * order;
		}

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

		const parsed = Number.parseFloat(value.replace(/,/g, '').trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}

	function durationToSeconds(value: string | null | undefined): number {
		if (!value) return 0;
		const match = /^(\d+):(\d{2})$/.exec(value.trim());
		if (!match) return 0;
		const minutes = Number.parseInt(match[1], 10);
		const seconds = Number.parseInt(match[2], 10);
		return minutes * 60 + seconds;
	}

	function parseKdaValue(value: string | null | undefined): number {
		if (!value) return 0;
		if (value.toLowerCase() === 'perfect') return Number.POSITIVE_INFINITY;
		return parseNumber(value);
	}
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Champion Analytics</h2>
	</header>

	{#if champions.length}
		<div class="space-y-6">
			<div
				class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
			>
				<table class="min-w-full divide-y divide-slate-900/60 text-sm">
					<thead class="bg-slate-950/60 text-xs uppercase tracking-wide text-slate-500">
						<tr>
							{#each championHeaders as header}
								<th
									class={`px-4 py-3 ${
										header.align === 'right' ? 'text-right' : 'text-left'
									}`}
								>
									<button
										type="button"
										class={`flex items-center gap-1 text-xs font-semibold uppercase tracking-tight transition ${
											header.align === 'right' ? 'justify-end' : 'justify-start'
										} ${
											championSort.key === header.key
												? 'text-slate-200'
												: 'text-slate-500 hover:text-slate-300'
										}`}
										onclick={() => setChampionSort(header.key)}
										title={header.tooltip}
										aria-label={`Sort by ${header.tooltip}`}
									>
										<span>{header.shortLabel}</span>
										{#if championSort.key === header.key}
											<svg
												class={`h-2.5 w-2.5 text-slate-300 transition-transform ${
													championSort.direction === 'desc' ? '' : 'rotate-180'
												}`}
												viewBox="0 0 12 12"
												aria-hidden="true"
											>
												<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
											</svg>
										{/if}
									</button>
								</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
						{#each sortedChampions as champion}
							<tr class="transition hover:bg-slate-900/40">
								<th class="px-4 py-3 text-left font-medium text-slate-200">
									<div class="flex items-center gap-3">
										<ChampionIcon
											champion={champion.champion}
											class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
											imageClass="object-cover"
										/>
										<span>{champion.champion}</span>
									</div>
								</th>
								<td class="px-4 py-3 text-right text-slate-300">{champion.picks}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.bans}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.presence}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.wins}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.losses}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.winRate}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.kda}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.averageGameTime}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.csPerMin}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.damagePerMin}</td>
								<td class="px-4 py-3 text-right text-slate-300">{champion.goldPerMin}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			{#if banRateLeaders.length}
				<div
					class="overflow-hidden rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
				>
					<div class="border-b border-slate-900/60 bg-slate-950/60 px-4 py-3">
						<h3 class="text-sm font-semibold uppercase tracking-wide text-slate-200">
							Ban Rate Spotlight
						</h3>
						<p class="text-xs text-slate-400">Most banned champions across recorded games.</p>
					</div>
					<ul class="divide-y divide-slate-900/50">
						{#each banRateLeaders as entry (entry.champion)}
							<li class="flex items-center justify-between px-4 py-3 text-sm">
								<div class="flex items-center gap-3">
									<ChampionIcon
										champion={entry.champion}
										class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
										imageClass="object-cover"
									/>
									<div>
										<p class="font-medium text-slate-200">{entry.champion}</p>
										<p class="text-xs text-slate-400">
											Pick rate {entry.pickRate} | Presence {entry.presence}
										</p>
									</div>
								</div>
								<div class="text-right">
									<p class="text-base font-semibold text-slate-100">{entry.banRate}</p>
									<p class="text-xs text-slate-500">Bans {entry.bans}</p>
								</div>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No champion data yet. Add a parsed game JSON to start building the analytics grid.
		</div>
	{/if}
</section>
