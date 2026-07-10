<script lang="ts">
  type Role = 'Top' | 'Jungle' | 'Mid' | 'Bot' | 'Support';

  type RawPlayerStats = {
    player: string;
    team: string;
    role: Role;
    champion: string;
    games: number;
    wins: number;
    kda: number;
    damageShare: number;
    csPerMin: number;
    goldPerMin: number;
    objDmgPerMin: number;
    visionPer10: number;
    wardsClearedPer10: number;
    controlWardsPerGame: number;
  };

  const rawPlayers: RawPlayerStats[] = [
    {
      player: 'Arker',
      team: 'FraudBoners Forever',
      role: 'Bot',
      champion: 'Zeri',
      games: 6,
      wins: 4,
      kda: 6.4,
      damageShare: 33,
      csPerMin: 9.1,
      goldPerMin: 429,
      objDmgPerMin: 315,
      visionPer10: 5.4,
      wardsClearedPer10: 2.1,
      controlWardsPerGame: 1.8,
    },
    {
      player: 'Tiewhy',
      team: 'FraudBoners Forever',
      role: 'Support',
      champion: 'Sona',
      games: 6,
      wins: 4,
      kda: 3.8,
      damageShare: 11,
      csPerMin: 1.5,
      goldPerMin: 285,
      objDmgPerMin: 172,
      visionPer10: 29.4,
      wardsClearedPer10: 6.8,
      controlWardsPerGame: 3.6,
    },
    {
      player: 'Tree Otter',
      team: '4C1C',
      role: 'Jungle',
      champion: 'Lee Sin',
      games: 5,
      wins: 3,
      kda: 4.9,
      damageShare: 19,
      csPerMin: 6.2,
      goldPerMin: 365,
      objDmgPerMin: 442,
      visionPer10: 13.1,
      wardsClearedPer10: 5.9,
      controlWardsPerGame: 2.4,
    },
    {
      player: 'Zekbone',
      team: 'TK Nation',
      role: 'Top',
      champion: 'Aatrox',
      games: 5,
      wins: 3,
      kda: 5.6,
      damageShare: 28,
      csPerMin: 7.9,
      goldPerMin: 401,
      objDmgPerMin: 337,
      visionPer10: 8.2,
      wardsClearedPer10: 2.9,
      controlWardsPerGame: 2.0,
    },
    {
      player: 'Pippylvr',
      team: 'TK Nation',
      role: 'Mid',
      champion: 'Orianna',
      games: 5,
      wins: 2,
      kda: 4.7,
      damageShare: 26,
      csPerMin: 8.8,
      goldPerMin: 392,
      objDmgPerMin: 281,
      visionPer10: 11.4,
      wardsClearedPer10: 3.1,
      controlWardsPerGame: 1.6,
    },
    {
      player: 'Choppsticcs',
      team: '4C1C',
      role: 'Mid',
      champion: 'Irelia',
      games: 6,
      wins: 4,
      kda: 9.2,
      damageShare: 31,
      csPerMin: 9.4,
      goldPerMin: 417,
      objDmgPerMin: 305,
      visionPer10: 9.7,
      wardsClearedPer10: 3.4,
      controlWardsPerGame: 1.9,
    },
    {
      player: 'Teeger',
      team: "Pippy's Party",
      role: 'Bot',
      champion: 'Caitlyn',
      games: 5,
      wins: 2,
      kda: 2.1,
      damageShare: 21,
      csPerMin: 8.3,
      goldPerMin: 371,
      objDmgPerMin: 244,
      visionPer10: 4.8,
      wardsClearedPer10: 1.7,
      controlWardsPerGame: 1.2,
    },
  ];

  type SortKey = keyof Pick<
    RawPlayerStats,
    | 'kda'
    | 'damageShare'
    | 'csPerMin'
    | 'goldPerMin'
    | 'objDmgPerMin'
    | 'visionPer10'
    | 'wardsClearedPer10'
    | 'controlWardsPerGame'
  >;

  const sortOptions: { label: string; key: SortKey }[] = [
    { label: 'KDA', key: 'kda' },
    { label: 'Damage Share %', key: 'damageShare' },
    { label: 'CS / Min', key: 'csPerMin' },
    { label: 'Gold / Min', key: 'goldPerMin' },
    { label: 'Objective Damage / Min', key: 'objDmgPerMin' },
    { label: 'Vision / 10', key: 'visionPer10' },
    { label: 'Wards Cleared / 10', key: 'wardsClearedPer10' },
    { label: 'Control Wards / Game', key: 'controlWardsPerGame' },
  ];

  const roleOptions: Array<'All' | Role> = [
    'All',
    'Top',
    'Jungle',
    'Mid',
    'Bot',
    'Support',
  ];

  let roleSelection = $state<'All' | Role>('All');
  let currentSort = $state<SortKey>('damageShare');
  let sortDirection = $state<'desc' | 'asc'>('desc');

  const scopedPlayers = $derived(
    roleSelection === 'All'
      ? rawPlayers
      : rawPlayers.filter((player) => player.role === roleSelection),
  );

  const sortedPlayers = $derived.by(() =>
    [...scopedPlayers].sort((a, b) => {
      const diff = a[currentSort] - b[currentSort];
      return sortDirection === 'desc' ? diff * -1 : diff;
    }),
  );

  const toggleSort = (key: SortKey) => {
    if (key === currentSort) {
      sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
    } else {
      currentSort = key;
      sortDirection = 'desc';
    }
  };
</script>

<section class="space-y-6">
  <header class="flex flex-col gap-1">
    <h2 class="text-2xl font-semibold text-[var(--text-default)]">
      Sortable Stat Grids
    </h2>
    <p class="text-sm text-[var(--text-muted)]">
      Reference view for season-filtered player and team metrics.
    </p>
  </header>

  <div class="ui-panel-muted p-4">
    <div class="flex flex-wrap items-center gap-3">
      <label class="text-sm font-medium text-[var(--text-muted)]">
        Role filter
        <select
          class="ui-select ui-control--sm ml-2"
          bind:value={roleSelection}
        >
          {#each roleOptions as role}
            <option value={role}>{role}</option>
          {/each}
        </select>
      </label>

      <label class="text-sm font-medium text-[var(--text-muted)]">
        Default sort
        <select class="ui-select ui-control--sm ml-2" bind:value={currentSort}>
          {#each sortOptions as option}
            <option value={option.key}>{option.label}</option>
          {/each}
        </select>
      </label>
    </div>
  </div>

  <div class="ui-panel scrollbar-theme overflow-x-auto">
    <table class="ui-table">
      <thead>
        <tr>
          <th class="px-4 py-3 text-left">Player</th>
          <th class="px-4 py-3 text-left">Team</th>
          <th class="px-4 py-3 text-left">Role</th>
          <th class="px-4 py-3 text-left">Champion</th>
          <th class="px-4 py-3 text-left">Games</th>
          <th class="px-4 py-3 text-left">Wins</th>
          {#each sortOptions as option}
            <th class="px-4 py-3 text-left">
              <button
                type="button"
                class="inline-flex items-center gap-1 text-[var(--text-muted)] transition hover:text-[var(--text-inverse)]"
                onclick={() => toggleSort(option.key)}
              >
                {option.label}
                <span class="text-[10px] text-[var(--text-subtle)]">
                  {#if currentSort === option.key}
                    {sortDirection === 'desc' ? '▼' : '▲'}
                  {/if}
                </span>
              </button>
            </th>
          {/each}
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--border-default)]">
        {#each sortedPlayers as entry}
          <tr class="transition hover:bg-[var(--surface-panel-muted)]">
            <td class="px-4 py-3 font-semibold text-[var(--text-default)]"
              >{entry.player}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]">{entry.team}</td>
            <td class="px-4 py-3 text-[var(--text-muted)]">{entry.role}</td>
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.champion}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]">{entry.games}</td>
            <td class="px-4 py-3 text-[var(--text-default)]">{entry.wins}</td>
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.kda.toFixed(1)}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.damageShare}%</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.csPerMin.toFixed(1)}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.goldPerMin}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.objDmgPerMin}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.visionPer10.toFixed(1)}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.wardsClearedPer10.toFixed(1)}</td
            >
            <td class="px-4 py-3 text-[var(--text-default)]"
              >{entry.controlWardsPerGame.toFixed(1)}</td
            >
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <p class="text-sm text-[var(--text-muted)]">
    Values on this page are driven by season-filtered sample statistics for
    quick inspection of the table behavior. Data source wiring can replace these
    samples as needed.
  </p>
</section>
