<script lang="ts">
  import { page } from '$app/stores';
  import type { StatsPageData } from '$lib/server/stats-aggregator';
  import ChampionAnalyticsPanel from './_components/ChampionAnalyticsPanel.svelte';
  import OverviewPanel from './_components/OverviewPanel.svelte';
  import PlayerHighlightsPanel from './_components/PlayerHighlightsPanel.svelte';
  import TeamPerformancePanel from './_components/TeamPerformancePanel.svelte';
  import { teamSelectionKey } from './_components/dashboard-helpers';

  const { data } = $props<{
    data: {
      collection: { collectionId: string; name: string };
      tournaments: Array<{
        tournamentId: string;
        name: string;
        stages: Array<{ stageId: string; name: string; format?: string }>;
      }>;
      stats: StatsPageData;
    };
  }>();

  const collectionName = $derived(
    data.collection.name ?? data.collection.collectionId,
  );
  const stats: StatsPageData = $derived(data.stats);
  const overviewMetrics = $derived(stats.overviewMetrics);
  const teamSummaries = $derived(stats.teamSummaries);
  const playerHighlights = $derived(stats.playerHighlights);
  const championAnalytics = $derived(stats.championAnalytics);

  const currentScope = $derived($page.url.searchParams.get('scope') ?? 'all');
  const showTournamentLabels = $derived(
    typeof currentScope === 'string' && currentScope.startsWith('tournament:'),
  );

  let selectedTeamKey = $state<string | null>(null);

  $effect(() => {
    if (teamSummaries.length < 3) {
      selectedTeamKey = null;
      return;
    }

    const selectedExists = teamSummaries.some(
      (team) => teamSelectionKey(team) === selectedTeamKey,
    );
    if (!selectedExists) {
      selectedTeamKey = teamSelectionKey(teamSummaries[0]);
    }
  });
</script>

<section class="space-y-8">
  <OverviewPanel {collectionName} {overviewMetrics} />

  <TeamPerformancePanel
    {teamSummaries}
    {showTournamentLabels}
    {selectedTeamKey}
    onSelectTeam={(key) => {
      selectedTeamKey = key;
    }}
  />

  <ChampionAnalyticsPanel {championAnalytics} />

  <PlayerHighlightsPanel {playerHighlights} {showTournamentLabels} />
</section>
