<script lang="ts">
  import type { Player, Role } from '$lib/types/player';
  import type { RankFilter } from '$lib/utils/draft-page';
  import type { Team } from '$lib/utils/teams';
  import TournamentDraftToolbar from './TournamentDraftToolbar.svelte';
  import TournamentPlayerPool from './TournamentPlayerPool.svelte';
  import TournamentTeamGrid from './TournamentTeamGrid.svelte';

  const p = $props<{
    teams: Team[];
    players: Player[];
    playerPool: Player[];
    settings: { searchTerm: string };
    canEdit: boolean;
    canSaveTournament: boolean;
    selectedRoles: Role[];
    selectedRanks: RankFilter[];
    onAddTeam: () => void;
    onRemoveLastTeam: () => void;
    onRemoveTeam: (index: number) => void;
    onRenameTeam: (index: number, value: string) => void;
    onReset: () => void;
    onSave: () => void;
    onAssign: (teamIndex: number, role: Role, player: Player | null) => void;
    onSearchChange: (value: string) => void;
    onRoleChange: (roles: Role[]) => void;
    onRankChange: (ranks: RankFilter[]) => void;
    onDragStart: (player: Player, event: DragEvent) => void;
  }>();
</script>

<div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
  <section class="min-w-0 space-y-4">
    <TournamentDraftToolbar
      teamCount={p.teams.length}
      canEdit={p.canEdit}
      canSaveTournament={p.canSaveTournament}
      onAddTeam={p.onAddTeam}
      onRemoveLastTeam={p.onRemoveLastTeam}
      onReset={p.onReset}
      onSave={p.onSave}
    />
    <TournamentTeamGrid
      teams={p.teams}
      playerPool={p.playerPool}
      canEdit={p.canEdit}
      onRemoveTeam={p.onRemoveTeam}
      onRenameTeam={p.onRenameTeam}
      onAssign={p.onAssign}
    />
  </section>

  <TournamentPlayerPool
    players={p.players}
    searchTerm={p.settings.searchTerm}
    selectedRoles={p.selectedRoles}
    selectedRanks={p.selectedRanks}
    onSearchChange={p.onSearchChange}
    onRoleChange={p.onRoleChange}
    onRankChange={p.onRankChange}
    onDragStart={p.onDragStart}
  />
</div>
