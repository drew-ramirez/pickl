<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import SortableGrid from '$lib/components/system/SortableGrid.svelte';
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import SpotlightCard from '$lib/components/system/SpotlightCard.svelte';
  import type { SpotlightTone } from '$lib/components/system/SpotlightCard.svelte';
  import type {
    ChampionDetail,
    ChampionAnalyticsEntry,
  } from '$lib/server/stats-aggregator';
  import {
    parseKdaValue,
    parseNumberValue,
    percentToNumber,
  } from '$lib/utils/stats-format';
  import {
    championAccessors,
    championColumns,
    formatChampionCell,
    type ChampionColumnKey,
  } from './columns';

  const props = $props<{
    data: {
      collectionId: string;
      champions: ChampionDetail[];
      championAnalytics: ChampionAnalyticsEntry[];
    };
  }>();

  const champions = $derived<ChampionDetail[]>(props.data?.champions ?? []);
  const analytics = $derived<ChampionAnalyticsEntry[]>(
    props.data?.championAnalytics ?? [],
  );
  const analyticsByChampion = $derived<Map<string, ChampionAnalyticsEntry>>(
    new Map(analytics.map((entry) => [entry.champion, entry])),
  );

  const gridChampions = $derived(
    champions.map((row) => {
      const banRate = analyticsByChampion.get(row.champion)?.banRate ?? '--';
      return {
        ...row,
        banRate,
        banRateValue:
          typeof banRate === 'string'
            ? Number.parseFloat(banRate.replace('%', ''))
            : 0,
      };
    }),
  );

  const initialSort = {
    key: 'picks' as ChampionColumnKey,
    direction: 'desc' as const,
  };

  type ChampionSpotlight = {
    label: string;
    value: string;
    champion: ChampionDetail & { banRate?: string; banRateValue?: number };
    detail: string;
    tone: SpotlightTone;
  };

  const bestChampionBy = (
    score: (
      champion: ChampionDetail & { banRate?: string; banRateValue?: number },
    ) => number,
    filter: (
      champion: ChampionDetail & { banRate?: string; banRateValue?: number },
    ) => boolean = () => true,
  ) =>
    gridChampions.reduce<
      (ChampionDetail & { banRate?: string; banRateValue?: number }) | null
    >((best, champion) => {
      if (!filter(champion)) return best;
      const championScore = score(champion);
      if (
        !Number.isFinite(championScore) &&
        championScore !== Number.POSITIVE_INFINITY
      )
        return best;
      if (!best) return champion;
      return championScore > score(best) ? champion : best;
    }, null);

  const championSpotlights = $derived.by(() => {
    const hasReliableSample = (
      champion: ChampionDetail & { banRate?: string; banRateValue?: number },
    ) => champion.picks > 5;
    const mostPicked = bestChampionBy(
      (champion) => champion.picks,
      hasReliableSample,
    );
    const mostBanned = bestChampionBy(
      (champion) => champion.bans,
      hasReliableSample,
    );
    const bestWinRate = bestChampionBy(
      (champion) => percentToNumber(champion.winRate),
      hasReliableSample,
    );
    const bestKda = bestChampionBy(
      (champion) => parseKdaValue(champion.kda),
      hasReliableSample,
    );
    const cards: ChampionSpotlight[] = [];

    if (mostPicked) {
      cards.push({
        label: 'Most Picked',
        value: String(mostPicked.picks),
        champion: mostPicked,
        detail: `${mostPicked.winRate} WR`,
        tone: 'info',
      });
    }
    if (mostBanned) {
      cards.push({
        label: 'Most Banned',
        value: String(mostBanned.bans),
        champion: mostBanned,
        detail: `${mostBanned.banRate ?? '--'} ban rate`,
        tone: 'danger',
      });
    }
    if (bestWinRate) {
      cards.push({
        label: 'Best WR',
        value: bestWinRate.winRate,
        champion: bestWinRate,
        detail: `${bestWinRate.picks} picks`,
        tone: 'success',
      });
    }
    if (bestKda) {
      cards.push({
        label: 'Best KDA',
        value: bestKda.kda,
        champion: bestKda,
        detail: `${parseNumberValue(bestKda.damagePerMin).toFixed(0)} DPM`,
        tone: 'warning',
      });
    }

    return cards;
  });
</script>

<section class="space-y-6">
  {#if champions.length}
    {#if championSpotlights.length}
      <div class="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {#each championSpotlights as card}
          <SpotlightCard
            label={card.label}
            value={card.value}
            title={card.champion.champion}
            detail={card.detail}
            tone={card.tone}
          >
            {#snippet media()}
              <ChampionIcon
                champion={card.champion.champion}
                class="h-full w-full rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-panel)]"
                imageClass="object-cover"
                framed={false}
              />
            {/snippet}
          </SpotlightCard>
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
            <span
              >{formatChampionCell(row, column.key as ChampionColumnKey)}</span
            >
          {/if}
        {/snippet}
      </SortableGrid>
    </Panel>
  {:else}
    <EmptyState
      title="No champion data yet"
      description="Import stats to populate this grid."
    />
  {/if}
</section>
