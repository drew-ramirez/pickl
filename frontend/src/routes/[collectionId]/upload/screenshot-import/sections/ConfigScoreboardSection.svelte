<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import TeamConfigCard from './_components/config/TeamConfigCard.svelte';
  import type {
    ChampionOption,
    CollectionPlayer,
    ObjectiveKey,
    ObjectiveSlot,
    PlayerRow,
    ScreenshotConfig,
    TeamObjectives,
    TeamSide,
  } from '../types';

  const props = $props<{
    players: PlayerRow[];
    config: ScreenshotConfig;
    teamNames: Record<TeamSide, string>;
    teamOrder: TeamSide[];
    champions: ChampionOption[];
    pendingChampionSwap: string | null;
    pendingStatsSwap: string | null;
    objectives: Record<TeamSide, TeamObjectives>;
    collectionPlayers?: CollectionPlayer[];
  }>();

  const players = $derived(props.players);
  const config = $derived(props.config);
  const teamNames = $derived(props.teamNames);
  const champions = $derived(props.champions);
  const objectives = $derived(props.objectives);
  const collectionPlayers = $derived(props.collectionPlayers ?? []);

  const dispatch = createEventDispatcher<{
    setTeam1Side: { side: 'Blue Side' | 'Red Side' };
    updateBan: { side: TeamSide; index: number; value: string };
    updatePlayer: { id: string; field: keyof PlayerRow; value: string };
    updateObjective: { side: TeamSide; key: ObjectiveKey; value: string };
    toggleSwap: { id: string };
    toggleStatsSwap: { id: string };
  }>();

  const orderedSides = $derived(
    config.team1_side === 'Blue Side'
      ? (['blue', 'red'] as TeamSide[])
      : (['red', 'blue'] as TeamSide[]),
  );

  let activeSearch = $state<string | null>(null);

  const objectiveSlots: ObjectiveSlot[] = [
    { key: 'towers', label: 'Towers' },
    { key: 'inhibitors', label: 'Inhibitors' },
    { key: 'barons', label: 'Barons' },
    { key: 'dragons', label: 'Dragons' },
    { key: 'heralds', label: 'Heralds' },
    { key: 'grubs', label: 'Voidgrubs' },
  ];

  const teamRoster = (side: TeamSide) =>
    players.filter((row: PlayerRow) => row.team === side);
  const bansFor = (side: TeamSide) =>
    side === 'blue' ? config.blue_bans : config.red_bans;
  const MIN_ROWS = 5;

  const rowsFor = (side: TeamSide) => {
    const roster = teamRoster(side);
    const bans = bansFor(side);
    const len = Math.max(roster.length, bans.length, MIN_ROWS);
    return Array.from({ length: len }, (_, index) => index);
  };

  const normalize = (value: string) =>
    (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const getChampionSuggestions = (query: string) => {
    const q = normalize(query);
    if (!q) return champions.slice(0, 10);
    const starts = champions.filter((champion: ChampionOption) =>
      normalize(champion.displayName).startsWith(q),
    );
    const includes = champions.filter(
      (champion: ChampionOption) =>
        !starts.includes(champion) &&
        normalize(champion.displayName).includes(q),
    );
    return [...starts, ...includes].slice(0, 10);
  };

  const getSummonerSuggestions = (query: string) => {
    const q = normalize(query);
    if (!q) return collectionPlayers;
    const starts = collectionPlayers.filter((player: CollectionPlayer) =>
      normalize(player.name).startsWith(q),
    );
    const includes = collectionPlayers.filter(
      (player: CollectionPlayer) =>
        !starts.includes(player) && normalize(player.name).includes(q),
    );
    return [...starts, ...includes];
  };

  const handleTeam1Side = (value: 'Blue Side' | 'Red Side') => {
    dispatch('setTeam1Side', { side: value });
  };

  const handleBanInput = (side: TeamSide, index: number, value: string) => {
    dispatch('updateBan', { side, index, value });
  };

  const handlePlayerInput = (
    id: string,
    field: keyof PlayerRow,
    value: string,
  ) => {
    dispatch('updatePlayer', { id, field, value });
  };

  const handleObjectiveInput = (
    side: TeamSide,
    key: ObjectiveKey,
    value: string,
  ) => {
    dispatch('updateObjective', { side, key, value });
  };

  const openSearch = (id: string) => {
    activeSearch = id;
  };

  const closeSearch = () => {
    activeSearch = null;
  };

  const pickSummoner = (playerId: string, suggestion: CollectionPlayer) => {
    handlePlayerInput(playerId, 'summoner', suggestion.name);
    closeSearch();
  };

  onMount(() => {
    if (typeof window === 'undefined') return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-champsearch]')) {
        activeSearch = null;
      }
    };

    window.addEventListener('click', closeOnOutsideClick, true);
    return () => window.removeEventListener('click', closeOnOutsideClick, true);
  });
</script>

<Panel
  title="Review scoreboard assignments"
  description="Set Team 1 side and enter player names. Champions and bans are inferred from the scoreboard; blank values can be corrected here before saving."
  bodyClass="space-y-5"
>
  <div
    class="mb-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
  >
    <div class="space-y-1.5">
      <label for="team-1-side" class="ui-label">Team 1 side</label>
      <select
        id="team-1-side"
        class="ui-select w-full md:w-[180px]"
        value={config.team1_side}
        onchange={(event) =>
          handleTeam1Side(
            ((event.currentTarget as HTMLSelectElement).value as
              | 'Blue Side'
              | 'Red Side') ?? 'Blue Side',
          )}
      >
        <option value="Blue Side">Blue Side</option>
        <option value="Red Side">Red Side</option>
      </select>
    </div>
    <p class="text-sm text-[var(--text-muted)]">
      This must match which team was on the left in the real scoreboard.
    </p>
  </div>

  <div class="grid gap-6 lg:grid-cols-2">
    {#each orderedSides as side}
      {@const isTeam1 =
        (config.team1_side === 'Blue Side' && side === 'blue') ||
        (config.team1_side === 'Red Side' && side === 'red')}
      <TeamConfigCard
        {side}
        teamName={teamNames[side]}
        {isTeam1}
        roster={teamRoster(side)}
        bans={bansFor(side)}
        rows={rowsFor(side)}
        objectives={objectives[side]}
        {objectiveSlots}
        {activeSearch}
        collectionPlayerCount={collectionPlayers.length}
        {getChampionSuggestions}
        {getSummonerSuggestions}
        onOpenSearch={openSearch}
        onCloseSearch={closeSearch}
        onUpdatePlayer={handlePlayerInput}
        onUpdateBan={handleBanInput}
        onUpdateObjective={handleObjectiveInput}
        onPickSummoner={pickSummoner}
      />
    {/each}
  </div>
</Panel>
