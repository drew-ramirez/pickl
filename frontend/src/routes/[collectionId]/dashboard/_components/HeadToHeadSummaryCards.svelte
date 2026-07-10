<script lang="ts">
  import { teamLabel, type TeamSummary } from './dashboard-helpers';

  const props = $props<{
    leftTeam: TeamSummary;
    rightTeam: TeamSummary;
    showTournamentLabels: boolean;
  }>();
</script>

<div class="grid gap-3 md:grid-cols-2">
  <div class="rounded-[8px] bg-[rgba(19,165,255,0.055)] p-4">
    <p class="text-xs font-semibold text-[var(--color-info)]">
      {teamLabel(props.leftTeam, props.showTournamentLabels)}
    </p>
    <p class="mt-2 text-2xl font-semibold tracking-tight text-white">
      {props.leftTeam.winRate}
    </p>
    <p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
      Record {props.leftTeam.record}
    </p>
  </div>
  <div class="rounded-[8px] bg-[rgba(255,0,72,0.045)] p-4 lg:text-right">
    <p class="text-xs font-semibold text-[var(--color-danger)]">
      {teamLabel(props.rightTeam, props.showTournamentLabels)}
    </p>
    <p class="mt-2 text-2xl font-semibold tracking-tight text-white">
      {props.rightTeam.winRate}
    </p>
    <p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
      Record {props.rightTeam.record}
    </p>
  </div>
</div>
