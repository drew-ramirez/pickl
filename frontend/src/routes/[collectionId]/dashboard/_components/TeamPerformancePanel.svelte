<script lang="ts">
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import DesktopTeamRankingTable from './DesktopTeamRankingTable.svelte';
  import HeadToHeadMvpCards from './HeadToHeadMvpCards.svelte';
  import HeadToHeadSummaryCards from './HeadToHeadSummaryCards.svelte';
  import MobileTeamRankingCards from './MobileTeamRankingCards.svelte';
  import SelectedTeamRosterDetail from './SelectedTeamRosterDetail.svelte';
  import SideComparisonMetricGrid from './SideComparisonMetricGrid.svelte';
  import {
    getHeadToHeadTeams,
    getSideComparisonCards,
    teamSelectionKey,
    type TeamSummary,
  } from './dashboard-helpers';

  const props = $props<{
    teamSummaries: TeamSummary[];
    showTournamentLabels: boolean;
    selectedTeamKey: string | null;
    onSelectTeam: (key: string) => void;
  }>();

  const headToHeadTeams = $derived(
    getHeadToHeadTeams(props.teamSummaries, props.showTournamentLabels),
  );
  const sideComparisonCards = $derived(getSideComparisonCards(headToHeadTeams));
  const selectedTeam = $derived.by(() =>
    props.teamSummaries.length >= 3
      ? (props.teamSummaries.find(
          (team: TeamSummary) =>
            teamSelectionKey(team) === props.selectedTeamKey,
        ) ?? props.teamSummaries[0])
      : null,
  );
</script>

<Panel
  title="Team Performance"
  accent="blue"
  class="dashboard-panel"
  bodyClass="p-5"
>
  {#if props.teamSummaries.length}
    {#if props.teamSummaries.length === 2}
      {@const leftTeam = headToHeadTeams[0]}
      {@const rightTeam = headToHeadTeams[1]}
      {#if leftTeam && rightTeam}
        <div class="space-y-4">
          <HeadToHeadSummaryCards
            {leftTeam}
            {rightTeam}
            showTournamentLabels={props.showTournamentLabels}
          />
          <SideComparisonMetricGrid
            {leftTeam}
            {rightTeam}
            cards={sideComparisonCards}
            showTournamentLabels={props.showTournamentLabels}
          />
          <HeadToHeadMvpCards
            {leftTeam}
            {rightTeam}
            showTournamentLabels={props.showTournamentLabels}
          />
        </div>
      {/if}
    {:else}
      <div class="space-y-4">
        <DesktopTeamRankingTable
          teamSummaries={props.teamSummaries}
          showTournamentLabels={props.showTournamentLabels}
          selectedTeamKey={props.selectedTeamKey}
          onSelectTeam={props.onSelectTeam}
        />
        <MobileTeamRankingCards
          teamSummaries={props.teamSummaries}
          showTournamentLabels={props.showTournamentLabels}
          selectedTeamKey={props.selectedTeamKey}
          onSelectTeam={props.onSelectTeam}
        />

        {#if selectedTeam}
          <SelectedTeamRosterDetail
            team={selectedTeam}
            showTournamentLabels={props.showTournamentLabels}
          />
        {/if}
      </div>
    {/if}
  {:else}
    <EmptyState
      title="No team summaries yet"
      description="Add more matches to show team summaries and top contributors."
    />
  {/if}
</Panel>
