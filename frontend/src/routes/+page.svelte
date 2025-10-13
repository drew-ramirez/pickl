<script lang="ts">
  import { players } from '$lib/data/players';
  import PlayerCard from '$lib/components/PlayerCard.svelte';
  import TeamCard from '$lib/components/TeamCard.svelte';

  import type { Player, Role } from '$lib/types/player';
  import { coreRoles, initialTeams, type Team } from '$lib/utils/teams';

  let teams: Team[] = initialTeams();

  // remove a player from anywhere they might already be assigned
  const releasePlayer = (riotId: string) => {
    for (const t of teams) {
      for (const r of coreRoles) {
        if (t.slots[r]?.riotId === riotId) t.slots[r] = null;
      }
    }
  };

  // assia/clear a player on a team/role
  const assignPlayerToSlot = (teamIndex: number, role: Role, player: Player | null) => {
    const team = teams[teamIndex];
    if (!team) return;

    if (player) {
      releasePlayer(player.riotId);
      team.slots[role] = player;
    } else {
      team.slots[role] = null;
    }

    // trigger
    teams = [...teams];
  };
</script>

<div class="min-h-screen bg-slate-950 text-slate-100">
  <header class="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
    <div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight md:text-3xl">Tournament Draft Board</h1>
        <p class="text-sm text-slate-400">
          Drag players from the left into team role slots on the right.
        </p>
      </div>
    </div>
  </header>

	<!-- Players Sections -->
  <main class="mx-auto max-w-6xl grid grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-[1fr_2fr]">
    <section class="space-y-6">
      <h2 class="text-lg font-semibold text-slate-200">Available Players</h2>
      <div class="grid gap-3 md:grid-cols-2">
        {#each players as player}
          <PlayerCard {player} />
        {/each}
      </div>
    </section>

    <!-- Teams Sections -->
    <section class="space-y-6">
      {#each teams as team, index}
        <TeamCard
          {team}
          assign={(role, p) => assignPlayerToSlot(index, role, p)}
        />
      {/each}
    </section>
  </main>
</div>
