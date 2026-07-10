<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
  import {
    hasSignature,
    rosterForTeam,
    teamLabel,
    type TeamSummary,
  } from './dashboard-helpers';
  import { rosterMetricColumns } from './team-performance-config';

  const props = $props<{
    team: TeamSummary;
    showTournamentLabels: boolean;
  }>();

  const selectedRoster = $derived(rosterForTeam(props.team));
</script>

<section
  class="rounded-[8px] bg-black/18 p-3"
  aria-labelledby="selected-team-roster"
>
  <div
    class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
  >
    <div>
      <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
        Selected team
      </p>
      <h3
        id="selected-team-roster"
        class="mt-0.5 text-base font-semibold text-white"
      >
        {teamLabel(props.team, props.showTournamentLabels)}
      </h3>
    </div>
    <span class="status-chip w-fit">
      {props.team.winRate} WR | {props.team.record}
    </span>
  </div>

  <div
    class="scrollbar-theme mt-3 max-h-[28rem] overflow-auto rounded-[6px] bg-black/16"
  >
    {#if selectedRoster.length}
      <table class="ui-table min-w-[880px] table-fixed">
        <colgroup>
          <col class="w-44" />
          {#each rosterMetricColumns as column}
            <col class={column.widthClass} />
          {/each}
          <col class="w-40" />
        </colgroup>
        <thead>
          <tr>
            <th>Player</th>
            {#each rosterMetricColumns as column}
              <th>{column.label}</th>
            {/each}
            <th>Signature</th>
          </tr>
        </thead>
        <tbody>
          {#each selectedRoster as member, index}
            <tr class="h-14 transition hover:bg-[rgba(19,165,255,0.045)]">
              <th class="font-semibold text-white">
                <div class="flex min-w-0 items-center gap-2">
                  <span class="w-5 shrink-0 text-xs text-[var(--text-subtle)]">
                    #{index + 1}
                  </span>
                  <PlayerAvatar
                    player={member.name}
                    class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
                    placeholderClass="text-[0.6rem]"
                    imageClass="object-cover"
                  />
                  <span class="truncate text-sm">{member.name}</span>
                </div>
              </th>
              {#each rosterMetricColumns as column}
                <td class={column.cellClass}>{column.value(member)}</td>
              {/each}
              <td>
                {#if hasSignature(member.signatureChampion)}
                  <div class="flex min-w-0 items-center gap-2">
                    <ChampionIcon
                      champion={member.signatureChampion}
                      class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
                      imageClass="object-cover"
                      placeholderClass="text-[0.6rem]"
                      alt={`${member.signatureChampion} signature champion`}
                    />
                    <span
                      class="truncate text-sm font-semibold text-[var(--text-default)]"
                    >
                      {member.signatureChampion}
                    </span>
                  </div>
                {:else}
                  <span class="text-sm text-[var(--text-muted)]">--</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="px-3 py-2 text-sm text-[var(--text-muted)]">
        Player contributions will appear after more matches.
      </p>
    {/if}
  </div>
</section>
