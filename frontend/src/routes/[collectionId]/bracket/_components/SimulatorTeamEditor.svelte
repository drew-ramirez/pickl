<script lang="ts">
  import { bracket, setSimulatorTeamNames } from '$lib/stores/bracket';

  type Tournament = {
    tournamentId: string;
    name: string;
    teams?: Array<{ id?: string; name: string }>;
  };

  const props = $props<{
    tournaments: Tournament[];
  }>();

  const tournaments = $derived<Tournament[]>(props.tournaments ?? []);
  const currentNames = $derived<string[]>(
    $bracket.teams.map((team) => team.name),
  );

  function updateName(index: number, value: string) {
    const next = currentNames.slice();
    next[index] = value;
    setSimulatorTeamNames(next);
  }

  function loadTournamentTeams(event: Event) {
    const tournamentId = (event.currentTarget as HTMLSelectElement).value;
    const tournament = tournaments.find(
      (entry) => entry.tournamentId === tournamentId,
    );
    if (!tournament?.teams?.length) return;
    setSimulatorTeamNames(tournament.teams.map((team) => team.name));
  }
</script>

<section class="surface-card space-y-4 p-5">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <p class="text-sm font-semibold text-[var(--text-default)]">
        Simulator Teams
      </p>
    </div>
    {#if tournaments.some((tournament) => tournament.teams?.length)}
      <label class="ui-label min-w-56">
        Load from collection
        <select class="ui-select" onchange={loadTournamentTeams}>
          <option value="">Choose tournament teams</option>
          {#each tournaments.filter((tournament) => tournament.teams?.length) as tournament}
            <option value={tournament.tournamentId}>{tournament.name}</option>
          {/each}
        </select>
      </label>
    {/if}
  </div>

  <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
    {#each currentNames as name, index}
      <label class="ui-label">
        Seed {index + 1}
        <input
          class="ui-input"
          value={name}
          oninput={(event) =>
            updateName(index, (event.currentTarget as HTMLInputElement).value)}
        />
      </label>
    {/each}
  </div>
</section>
