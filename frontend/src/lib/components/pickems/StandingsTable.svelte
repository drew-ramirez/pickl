<script lang="ts">
  import type { PickemStanding } from '$lib/server/mongo/users-repository';
  export let standings: PickemStanding[];
</script>

<section class="space-y-4">
  <header class="space-y-1">
    <h3 class="text-xl font-semibold text-slate-100">Pick&#39;Em Standings</h3>
    <p class="text-sm text-slate-400">
      Scores reflect awarded points across crystal ball entries. Updates refresh when admins grade predictions.
    </p>
  </header>

  <div class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30">
    <table class="min-w-full divide-y divide-slate-900/60 text-sm">
      <thead class="bg-slate-950/60 text-xs tracking-wide text-slate-500 uppercase">
        <tr>
          <th class="px-4 py-3 text-left">Rank</th>
          <th class="px-4 py-3 text-left">Player</th>
          <th class="px-4 py-3 text-left">Total</th>
          <th class="px-4 py-3 text-left">Crystal</th>
          <th class="px-4 py-3 text-left">Stage</th>
          <th class="px-4 py-3 text-left">Answers</th>
          <th class="px-4 py-3 text-left">Stage Picks</th>
          <th class="px-4 py-3 text-left">Last Updated</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
        {#each standings as entry, index}
          <tr class="hover:bg-slate-900/40">
            <th class="px-4 py-3 text-left font-medium text-slate-200">#{index + 1}</th>
            <td class="px-4 py-3 text-slate-300">
              <div class="flex flex-col">
                <span class="font-semibold text-slate-100">{entry.displayName}</span>
                <span class="text-xs text-slate-500">@{entry.username}</span>
              </div>
            </td>
            <td class="px-4 py-3 text-slate-300">{entry.totalPoints}</td>
            <td class="px-4 py-3 text-slate-300">{entry.crystalPoints}</td>
            <td class="px-4 py-3 text-slate-300">{entry.stagePoints}</td>
            <td class="px-4 py-3 text-slate-300">{entry.answersSubmitted}</td>
            <td class="px-4 py-3 text-slate-300">{entry.stagePicksSubmitted}</td>
            <td class="px-4 py-3 text-slate-300">
              {entry.lastUpdatedAt ? new Date(entry.lastUpdatedAt).toLocaleString() : '--'}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
