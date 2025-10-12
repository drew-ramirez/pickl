<script lang="ts">
  import type { Player } from '$lib/types/player';
  export let player: Player;
</script>

<article class="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
  <header class="flex items-center justify-between">
    <h3 class="text-base font-semibold text-slate-100">{player.twitchUsername}</h3>
    <span class="text-xs text-slate-400">{player.playerType}</span>
  </header>
  <p class="text-xs text-slate-400">{player.riotId}</p>
  <div class="mt-2 text-xs text-slate-300">
    <span class="mr-2">Primary {player.primaryRole}</span>
    {#if player.secondaryRole !== 'N/A'}
      <span>Secondary {player.secondaryRole}</span>
    {/if}
  </div>
</article>
