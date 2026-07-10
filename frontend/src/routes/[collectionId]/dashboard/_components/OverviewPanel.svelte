<script lang="ts">
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import StatCard from '$lib/components/system/StatCard.svelte';
  import type { StatsPageData } from '$lib/server/stats-aggregator';
  import { metricDeltaKind, metricTone } from './dashboard-helpers';

  const props = $props<{
    collectionName: string;
    overviewMetrics: StatsPageData['overviewMetrics'];
  }>();
</script>

<Panel
  title={`${props.collectionName} Overview`}
  accent="purple"
  class="dashboard-panel"
>
  {#if props.overviewMetrics.length}
    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {#each props.overviewMetrics as metric}
        <StatCard
          label={metric.label}
          value={metric.value}
          deltaText={metric.change}
          deltaKind={metricDeltaKind(metric.change)}
          tone={metricTone(metric.label)}
          description={metric.description}
        />
      {/each}
    </div>
  {:else}
    <EmptyState
      class="mt-5"
      title="No overview metrics yet"
      description="Metrics will populate after match data is imported."
    />
  {/if}
</Panel>
