<script lang="ts">
  import type { PickemStanding } from '$lib/types/pickems';

  const props = $props<{
    standings: PickemStanding[];
  }>();

  const standings = $derived(props.standings);
</script>

<section class="ui-panel space-y-3">
  <div class="px-4 pt-4">
    <h3 class="text-xl font-semibold text-zinc-100">Pick'Em Standings</h3>
    <p class="text-sm text-zinc-400">
      Scores reflect awarded points across crystal ball entries.
    </p>
  </div>

  <div class="overflow-x-auto px-4 pt-2 pb-4">
    <table class="ui-table">
      <thead>
        <tr>
          <th>Rank</th>
          <th>Player</th>
          <th>Total</th>
          <th>Crystal</th>
          <th>Stage</th>
          <th>Answers</th>
          <th>Stage Picks</th>
          <th>Last Updated</th>
        </tr>
      </thead>
      <tbody>
        {#each standings as entry, index}
          <tr>
            <th>#{index + 1}</th>
            <td>
              <div class="flex flex-col">
                <span class="font-semibold text-zinc-100"
                  >{entry.displayName}</span
                >
                <span class="text-xs text-zinc-500">@{entry.username}</span>
              </div>
            </td>
            <td>{entry.totalPoints}</td>
            <td>{entry.crystalPoints}</td>
            <td>{entry.stagePoints}</td>
            <td>{entry.answersSubmitted}</td>
            <td>{entry.stagePicksSubmitted}</td>
            <td
              >{entry.lastUpdatedAt
                ? new Date(entry.lastUpdatedAt).toLocaleString()
                : '--'}</td
            >
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
