<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import type { StatsPageData } from '$lib/server/stats-aggregator';

  const props = $props<{
    championAnalytics: StatsPageData['championAnalytics'];
  }>();
</script>

<Panel
  title="Pick and Ban Champion Analytics"
  accent="gold"
  class="dashboard-panel"
>
  {#if props.championAnalytics.length}
    <div class="overflow-x-auto">
      <table class="ui-table">
        <thead>
          <tr>
            <th>Champion</th>
            <th>Pick Rate</th>
            <th>Ban Rate</th>
            <th>Presence</th>
            <th>Win Rate</th>
            <th>Games</th>
          </tr>
        </thead>
        <tbody>
          {#each props.championAnalytics as entry}
            <tr>
              <th class="font-medium text-[var(--text-default)]">
                <div class="flex items-center gap-3">
                  <ChampionIcon
                    champion={entry.champion}
                    class="h-9 w-9 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
                    imageClass="object-cover"
                  />
                  <span>{entry.champion}</span>
                </div>
              </th>
              <td>{entry.pickRate}</td>
              <td>{entry.banRate}</td>
              <td>{entry.presence}</td>
              <td>{entry.winRate}</td>
              <td>{entry.games}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <EmptyState
      title="No champion data yet"
      description="Champion analytics appear after match data is available."
    />
  {/if}
</Panel>
