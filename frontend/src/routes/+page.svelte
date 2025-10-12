<script lang="ts">
  import { players } from '$lib/data/players';
  import PlayerCard from '$lib/components/PlayerCard.svelte';
</script>

<section class="w-full max-w-lg space-y-6">
  <h2 class="text-lg font-semibold text-slate-200">Available Players</h2>
  <div class="grid gap-3">
    {#each players as player}
      <PlayerCard {player} />
    {/each}
  </div>
</section>
