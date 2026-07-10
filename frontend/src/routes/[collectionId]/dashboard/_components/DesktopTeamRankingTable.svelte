<script lang="ts">
  import {
    impactDamageLabel,
    impactKdaLabel,
    teamLabel,
    teamSelectionKey,
    type TeamSummary,
  } from './dashboard-helpers';
  import { teamRankingTableMetrics } from './team-performance-config';

  const props = $props<{
    teamSummaries: TeamSummary[];
    showTournamentLabels: boolean;
    selectedTeamKey: string | null;
    onSelectTeam: (key: string) => void;
  }>();

  const isSelectedTeam = (team: TeamSummary) =>
    props.selectedTeamKey === teamSelectionKey(team);
</script>

<div
  class="hidden overflow-x-auto rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-card)] md:block"
>
  <table class="ui-table min-w-[980px]">
    <thead>
      <tr>
        <th class="w-14">Rank</th>
        <th>Team</th>
        {#each teamRankingTableMetrics as metric}
          <th class={metric.headerClass}>{metric.label}</th>
        {/each}
        <th>MVP</th>
      </tr>
    </thead>
    <tbody>
      {#each props.teamSummaries as team, index}
        {@const impact = team.topPerformers[0]}
        {@const selected = isSelectedTeam(team)}
        <tr class="h-16 transition hover:bg-[rgba(19,165,255,0.045)]">
          <td class="w-14 text-[var(--text-subtle)]">#{index + 1}</td>
          <th class="font-semibold text-white" style="padding:0">
            <button
              type="button"
              class={`flex h-16 w-full min-w-0 cursor-pointer items-center px-4 text-left font-semibold transition hover:bg-[rgba(19,165,255,0.08)] hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)] ${
                selected
                  ? 'bg-[rgba(19,165,255,0.11)] text-[var(--color-info)]'
                  : 'text-white'
              }`}
              aria-pressed={selected}
              aria-label={`Show MVP details for ${teamLabel(team, props.showTournamentLabels)}`}
              onclick={() => props.onSelectTeam(teamSelectionKey(team))}
            >
              <span class="truncate"
                >{teamLabel(team, props.showTournamentLabels)}</span
              >
            </button>
          </th>
          {#each teamRankingTableMetrics as metric}
            <td class={metric.cellClass}>{metric.value(team)}</td>
          {/each}
          <td>
            {#if impact}
              <p class="min-w-0 truncate text-sm">
                <span class="font-semibold text-white">{impact.name}</span>
                <span class="text-[var(--text-muted)]">
                  | {impactDamageLabel(impact)} | {impactKdaLabel(impact)}
                </span>
              </p>
            {:else}
              <span class="text-sm text-[var(--text-muted)]">No MVP yet</span>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
