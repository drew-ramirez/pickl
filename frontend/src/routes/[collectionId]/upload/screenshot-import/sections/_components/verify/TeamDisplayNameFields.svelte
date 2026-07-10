<script lang="ts">
  import type { TeamSide } from '../../../types';

  const props = $props<{
    teamDisplayNames: Record<TeamSide, string>;
    team1Side: 'Blue Side' | 'Red Side';
    onSetTeamDisplayName: (side: TeamSide, value: string) => void;
  }>();

  const teamDisplayNames = $derived(props.teamDisplayNames);
  const team1Side = $derived(props.team1Side);
  const onSetTeamDisplayName = $derived(props.onSetTeamDisplayName);
  const team1ActualSide = $derived(team1Side === 'Blue Side' ? 'blue' : 'red');
  const team2ActualSide = $derived(team1Side === 'Blue Side' ? 'red' : 'blue');
</script>

<div class="grid gap-2 sm:grid-cols-2 sm:items-end">
  <div>
    <label
      for="team-1-display-name"
      class="text-[10px] font-semibold text-[var(--text-subtle)]"
    >
      Team 1 name ({team1Side === 'Blue Side' ? 'Blue Side' : 'Red Side'})
    </label>
    <input
      id="team-1-display-name"
      type="text"
      class="ui-input w-[240px]"
      placeholder="Team 1 display name"
      value={teamDisplayNames[team1ActualSide]}
      oninput={(event) =>
        onSetTeamDisplayName(
          team1ActualSide,
          (event.currentTarget as HTMLInputElement).value,
        )}
    />
  </div>
  <div>
    <label
      for="team-2-display-name"
      class="text-[10px] font-semibold text-[var(--text-subtle)]"
    >
      Team 2 name ({team1Side === 'Blue Side' ? 'Red Side' : 'Blue Side'})
    </label>
    <input
      id="team-2-display-name"
      type="text"
      class="ui-input w-[240px]"
      placeholder="Team 2 display name"
      value={teamDisplayNames[team2ActualSide]}
      oninput={(event) =>
        onSetTeamDisplayName(
          team2ActualSide,
          (event.currentTarget as HTMLInputElement).value,
        )}
    />
  </div>
</div>
