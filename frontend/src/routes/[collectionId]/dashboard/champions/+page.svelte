<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { ChampionDetail, ChampionAnalyticsEntry } from '$lib/server/stats-aggregator';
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
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-zinc-100">Champion Analytics</h2>
	</header>

	{#if champions.length}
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
