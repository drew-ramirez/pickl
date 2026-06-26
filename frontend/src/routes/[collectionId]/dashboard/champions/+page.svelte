<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { ChampionDetail, ChampionAnalyticsEntry } from '$lib/server/stats-aggregator';
	import { parseKdaValue, parseNumberValue, percentToNumber } from '$lib/utils/stats-format';
	import {
		championAccessors,
		championColumns,
		formatChampionCell,
		type ChampionColumnKey
	} from './columns';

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

	const gridChampions = $derived(
		champions.map((row) => {
			const banRate = analyticsByChampion.get(row.champion)?.banRate ?? '--';
			return {
				...row,
				banRate,
				banRateValue: typeof banRate === 'string' ? Number.parseFloat(banRate.replace('%', '')) : 0
			};
		})
	);

	const initialSort = { key: 'picks' as ChampionColumnKey, direction: 'desc' as const };

	type ChampionSpotlight = {
		label: string;
		value: string;
		champion: ChampionDetail & { banRate?: string; banRateValue?: number };
		detail: string;
		tone: 'blue' | 'green' | 'gold' | 'red';
	};

	const bestChampionBy = (
		score: (champion: ChampionDetail & { banRate?: string; banRateValue?: number }) => number,
		filter: (champion: ChampionDetail & { banRate?: string; banRateValue?: number }) => boolean = () =>
			true
	) =>
		gridChampions.reduce<(ChampionDetail & { banRate?: string; banRateValue?: number }) | null>(
			(best, champion) => {
				if (!filter(champion)) return best;
				const championScore = score(champion);
				if (!Number.isFinite(championScore) && championScore !== Number.POSITIVE_INFINITY) return best;
				if (!best) return champion;
				return championScore > score(best) ? champion : best;
			},
			null
		);

	const cardClasses = (tone: ChampionSpotlight['tone']) => {
		if (tone === 'green') {
			return 'border-emerald-400/25 bg-[linear-gradient(135deg,rgba(0,255,89,0.1),rgba(19,165,255,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		if (tone === 'gold') {
			return 'border-yellow-300/25 bg-[linear-gradient(135deg,rgba(255,224,146,0.13),rgba(156,106,255,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		if (tone === 'red') {
			return 'border-rose-400/25 bg-[linear-gradient(135deg,rgba(255,0,72,0.1),rgba(251,146,60,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		return 'border-sky-400/25 bg-[linear-gradient(135deg,rgba(19,165,255,0.13),rgba(156,106,255,0.035)_45%,rgba(20,20,20,0.76))]';
	};

	const championSpotlights = $derived.by(() => {
		const hasReliableSample = (
			champion: ChampionDetail & { banRate?: string; banRateValue?: number }
		) => champion.picks > 5;
		const mostPicked = bestChampionBy((champion) => champion.picks, hasReliableSample);
		const mostBanned = bestChampionBy((champion) => champion.bans, hasReliableSample);
		const bestWinRate = bestChampionBy(
			(champion) => percentToNumber(champion.winRate),
			hasReliableSample
		);
		const bestKda = bestChampionBy(
			(champion) => parseKdaValue(champion.kda),
			hasReliableSample
		);
		const cards: ChampionSpotlight[] = [];

		if (mostPicked) {
			cards.push({
				label: 'Most Picked',
				value: String(mostPicked.picks),
				champion: mostPicked,
				detail: `${mostPicked.winRate} WR`,
				tone: 'blue'
			});
		}
		if (mostBanned) {
			cards.push({
				label: 'Most Banned',
				value: String(mostBanned.bans),
				champion: mostBanned,
				detail: `${mostBanned.banRate ?? '--'} ban rate`,
				tone: 'red'
			});
		}
		if (bestWinRate) {
			cards.push({
				label: 'Best WR',
				value: bestWinRate.winRate,
				champion: bestWinRate,
				detail: `${bestWinRate.picks} picks`,
				tone: 'green'
			});
		}
		if (bestKda) {
			cards.push({
				label: 'Best KDA',
				value: bestKda.kda,
				champion: bestKda,
				detail: `${parseNumberValue(bestKda.damagePerMin).toFixed(0)} DPM`,
				tone: 'gold'
			});
		}

		return cards;
	});
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-zinc-100">Champion Analytics</h2>
	</header>

	{#if champions.length}
		{#if championSpotlights.length}
			<div class="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
				{#each championSpotlights as card}
					<article
						class={`relative min-h-[7.25rem] overflow-hidden rounded-[8px] border px-4 py-3 ${cardClasses(card.tone)}`}
					>
						<div class="relative z-10 flex min-h-[5.75rem] max-w-[calc(100%-6rem)] flex-col justify-between">
							<p class="text-xs font-bold text-[var(--color-accent-soft)] uppercase">
								{card.label}
							</p>
							<div>
								<p class="text-3xl font-semibold tracking-tight text-white">{card.value}</p>
								<p class="mt-2 truncate text-sm font-semibold text-[var(--text-default)]">
									{card.champion.champion}
								</p>
								<p class="mt-1 truncate text-xs text-[var(--text-muted)]">{card.detail}</p>
							</div>
						</div>
						<div class="absolute top-1/2 right-4 h-20 w-20 -translate-y-1/2 opacity-90">
							<ChampionIcon
								champion={card.champion.champion}
								class="h-full w-full rounded-[8px] border border-black/35 bg-zinc-950/70 [border-radius:8px]"
								imageClass="object-cover"
								framed={false}
							/>
						</div>
					</article>
				{/each}
			</div>
		{/if}

		<Panel>
			<SortableGrid
				rows={gridChampions}
				columns={championColumns}
				accessors={championAccessors}
				{initialSort}
				rowKey={(row) => row.champion}
			>
				{#snippet cell({ row, column, value })}
					{#if column.key === 'champion'}
						<div class="flex min-w-0 items-center gap-2">
							<ChampionIcon
								champion={row.champion}
								class="h-8 w-8 shrink-0 border-zinc-700/70 bg-zinc-900"
								imageClass="object-cover"
							/>
							<span class="truncate">{row.champion}</span>
						</div>
					{:else}
						<span>{formatChampionCell(row, column.key as ChampionColumnKey)}</span>
					{/if}
				{/snippet}
			</SortableGrid>
		</Panel>
	{:else}
		<EmptyState title="No champion data yet" description="Import stats to populate this grid." />
	{/if}
</section>
