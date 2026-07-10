<script lang="ts">
  import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
  import {
    impactLineLabel,
    teamLabel,
    teamSelectionKey,
    type TeamSummary,
  } from './dashboard-helpers';
  import { mobileTeamMetrics } from './team-performance-config';

  const props = $props<{
    teamSummaries: TeamSummary[];
    showTournamentLabels: boolean;
    selectedTeamKey: string | null;
    onSelectTeam: (key: string) => void;
  }>();

  const isSelectedTeam = (team: TeamSummary) =>
    props.selectedTeamKey === teamSelectionKey(team);
</script>

<div class="grid gap-3 md:hidden">
  {#each props.teamSummaries as team, index}
    {@const impact = team.topPerformers[0]}
    {@const selected = isSelectedTeam(team)}
    <section
      class={`rounded-[8px] border bg-[var(--surface-card)] p-3 ${
        selected
          ? 'border-[rgba(19,165,255,0.38)]'
          : 'border-[var(--border-default)]'
      }`}
      aria-labelledby={`team-performance-${index}`}
    >
      <div class="flex min-w-0 items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-xs font-semibold text-[var(--text-subtle)]">
            #{index + 1}
          </p>
          <h3 id={`team-performance-${index}`} class="mt-0.5">
            <button
              type="button"
              class={`max-w-full truncate rounded-[4px] text-left text-base font-semibold hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                selected ? 'text-[var(--color-info)]' : 'text-white'
              }`}
              aria-pressed={selected}
              aria-label={`Show MVP details for ${teamLabel(team, props.showTournamentLabels)}`}
              onclick={() => props.onSelectTeam(teamSelectionKey(team))}
            >
              {teamLabel(team, props.showTournamentLabels)}
            </button>
          </h3>
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1">
          <span class="status-chip">Record {team.record}</span>
          <span class="status-chip">{team.winRate}</span>
        </div>
      </div>

      <div class="mt-3 grid grid-cols-4 gap-2 text-xs">
        {#each mobileTeamMetrics as metric}
          <div>
            <p class="font-semibold text-[var(--text-subtle)]">
              {metric.label}
            </p>
            <p class="mt-0.5 font-semibold text-white">{metric.value(team)}</p>
          </div>
        {/each}
      </div>

      <div class="mt-3 border-t border-[var(--border-default)] pt-3">
        <p class="text-[11px] font-semibold text-[var(--text-subtle)]">MVP</p>
        {#if impact}
          <div class="mt-2 flex min-w-0 items-center gap-2">
            <PlayerAvatar
              player={impact.name}
              class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
              placeholderClass="text-[0.6rem]"
              imageClass="object-cover"
            />
            <p class="min-w-0 truncate text-sm text-white">
              {impactLineLabel(impact)}
            </p>
          </div>
        {:else}
          <p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
        {/if}
      </div>
    </section>
  {/each}
</div>
