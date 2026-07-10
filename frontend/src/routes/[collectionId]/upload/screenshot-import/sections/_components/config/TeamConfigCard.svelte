<script lang="ts">
  import BanEditor from './BanEditor.svelte';
  import ObjectiveGrid from './ObjectiveGrid.svelte';
  import RosterSlotEditor from './RosterSlotEditor.svelte';
  import type {
    ChampionOption,
    CollectionPlayer,
    ObjectiveKey,
    ObjectiveSlot,
    PlayerRow,
    TeamObjectives,
    TeamSide,
  } from '../../../types';

  const props = $props<{
    side: TeamSide;
    teamName: string;
    isTeam1: boolean;
    roster: PlayerRow[];
    bans: string[];
    rows: number[];
    objectives: TeamObjectives;
    objectiveSlots: ObjectiveSlot[];
    activeSearch: string | null;
    collectionPlayerCount: number;
    getChampionSuggestions: (query: string) => ChampionOption[];
    getSummonerSuggestions: (query: string) => CollectionPlayer[];
    onOpenSearch: (id: string) => void;
    onCloseSearch: () => void;
    onUpdatePlayer: (id: string, field: keyof PlayerRow, value: string) => void;
    onUpdateBan: (side: TeamSide, index: number, value: string) => void;
    onUpdateObjective: (
      side: TeamSide,
      key: ObjectiveKey,
      value: string,
    ) => void;
    onPickSummoner: (id: string, suggestion: CollectionPlayer) => void;
  }>();

  const side = $derived(props.side);
  const teamName = $derived(props.teamName);
  const isTeam1 = $derived(props.isTeam1);
  const roster = $derived(props.roster ?? []);
  const bans = $derived(props.bans ?? []);
  const rows = $derived(props.rows ?? []);
  const objectives = $derived(props.objectives);
  const objectiveSlots = $derived(props.objectiveSlots);
  const activeSearch = $derived(props.activeSearch);
  const collectionPlayerCount = $derived(props.collectionPlayerCount);
  const getChampionSuggestions = $derived(props.getChampionSuggestions);
  const getSummonerSuggestions = $derived(props.getSummonerSuggestions);
  const onOpenSearch = $derived(props.onOpenSearch);
  const onCloseSearch = $derived(props.onCloseSearch);
  const onUpdatePlayer = $derived(props.onUpdatePlayer);
  const onUpdateBan = $derived(props.onUpdateBan);
  const onUpdateObjective = $derived(props.onUpdateObjective);
  const onPickSummoner = $derived(props.onPickSummoner);
</script>

<div
  class="overflow-visible rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)]"
  data-player-count={collectionPlayerCount}
>
  <div
    class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'}`}
  >
    <span class="flex items-center gap-1">
      {teamName}
      <span class="text-sm font-semibold"
        >({isTeam1 ? 'Team 1' : 'Team 2'})</span
      >
    </span>
  </div>

  <div class="px-5 pt-5">
    <ObjectiveGrid
      {side}
      {objectives}
      slots={objectiveSlots}
      onUpdate={onUpdateObjective}
    />
  </div>

  <div class="px-5 pt-6 pb-5">
    <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div class="space-y-4">
        <div
          class="grid grid-cols-[34px_minmax(0,1fr)] rounded-[var(--radius-md)] bg-[var(--surface-panel-muted)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]"
        >
          <span class="text-center">#</span>
          <span>Champion / Summoner</span>
        </div>

        {#each rows as rowIndex}
          {@const player = roster[rowIndex]}
          <RosterSlotEditor
            {player}
            {rowIndex}
            {activeSearch}
            championSuggestions={player
              ? getChampionSuggestions(player.champion)
              : []}
            summonerSuggestions={player
              ? getSummonerSuggestions(player.summoner)
              : []}
            {onOpenSearch}
            {onCloseSearch}
            {onUpdatePlayer}
            {onPickSummoner}
          />
        {/each}
      </div>

      <div class="space-y-4">
        <div
          class="rounded-[var(--radius-md)] bg-[var(--surface-panel-muted)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]"
        >
          Bans
        </div>
        {#each rows as rowIndex}
          <BanEditor
            {side}
            {rowIndex}
            ban={bans[rowIndex] ?? ''}
            {activeSearch}
            suggestions={getChampionSuggestions(bans[rowIndex] ?? '')}
            {onOpenSearch}
            {onCloseSearch}
            {onUpdateBan}
          />
        {/each}
      </div>
    </div>
  </div>
</div>
