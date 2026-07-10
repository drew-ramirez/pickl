<script lang="ts">
  import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
  import {
    impactLineLabel,
    sideShortLabel,
    type TeamSummary,
  } from './dashboard-helpers';

  const props = $props<{
    leftTeam: TeamSummary;
    rightTeam: TeamSummary;
    showTournamentLabels: boolean;
  }>();
</script>

<div class="grid gap-3 md:grid-cols-2">
  {#each [props.leftTeam, props.rightTeam] as team, sideIndex}
    {@const impact = team.topPerformers[0]}
    <div class="rounded-[8px] bg-black/18 p-3">
      <p
        class={`text-[11px] font-semibold ${
          sideIndex === 0
            ? 'text-[var(--color-info)]'
            : 'text-[var(--color-danger)]'
        }`}
      >
        {sideShortLabel(team, props.showTournamentLabels)} MVP
      </p>
      {#if impact}
        <div class="mt-2 flex min-w-0 items-center gap-2">
          <PlayerAvatar
            player={impact.name}
            class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
            placeholderClass="text-[0.6rem]"
            imageClass="object-cover"
          />
          <p class="min-w-0 truncate text-sm font-semibold text-white">
            {impactLineLabel(impact, true)}
          </p>
        </div>
      {:else}
        <p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
      {/if}
    </div>
  {/each}
</div>
