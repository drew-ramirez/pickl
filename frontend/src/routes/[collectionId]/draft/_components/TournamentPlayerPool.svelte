<script lang="ts">
  import FunnelX from '@lucide/svelte/icons/funnel-x';
  import Panel from '$lib/components/system/Panel.svelte';
  import RankIcon from '$lib/components/draft/RankIcon.svelte';
  import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
  import type { Player, Role } from '$lib/types/player';
  import {
    canonicalRank,
    draftPlayerDisplayName,
    rankAbbreviation,
    rankBadgeClasses,
    rankFilterOptions,
    type RankFilter,
  } from '$lib/utils/draft-page';
  import { toOpggUrl } from '$lib/utils/riot-links';
  import { coreRoles } from '$lib/utils/teams';

  const p = $props<{
    players: Player[];
    searchTerm: string;
    selectedRoles: Role[];
    selectedRanks: RankFilter[];
    onSearchChange: (value: string) => void;
    onRoleChange: (roles: Role[]) => void;
    onRankChange: (ranks: RankFilter[]) => void;
    onDragStart: (player: Player, event: DragEvent) => void;
  }>();

  const roleOptions = coreRoles;
  const rankOptions = rankFilterOptions.filter((rank) => rank !== 'All');
  const selectedRoles = $derived(
    roleOptions.filter((role) => p.selectedRoles.includes(role)),
  );
  const selectedRanks = $derived(
    rankOptions.filter((rank) => p.selectedRanks.includes(rank)),
  );
  const activeFilterCount = $derived(
    selectedRoles.length + selectedRanks.length,
  );
  const displayPlayers = $derived(
    p.players
      .filter((player: Player) =>
        selectedRoles.length === 0
          ? true
          : selectedRoles.some(
              (role) =>
                player.primaryRole === role || player.secondaryRole === role,
            ),
      )
      .filter((player: Player) =>
        selectedRanks.length === 0
          ? true
          : selectedRanks.some(
              (rank) =>
                rank === canonicalRank(player.peakRank ?? player.lastRank),
            ),
      ),
  );

  function handleRoleToggle(role: Role, event: Event) {
    const checked = (event.currentTarget as HTMLInputElement).checked;
    const unique = new Set(
      checked
        ? [...selectedRoles, role]
        : selectedRoles.filter((selectedRole) => selectedRole !== role),
    );
    p.onRoleChange(roleOptions.filter((option) => unique.has(option)));
  }

  function handleRankToggle(rank: RankFilter, event: Event) {
    const checked = (event.currentTarget as HTMLInputElement).checked;
    const unique = new Set(
      checked
        ? [...selectedRanks, rank]
        : selectedRanks.filter((selectedRank) => selectedRank !== rank),
    );
    p.onRankChange(rankOptions.filter((option) => unique.has(option)));
  }

  const roleSummary = (roles: Role[]) =>
    !roles.length
      ? 'All Roles'
      : roles.length <= 2
        ? roles.join(' + ')
        : `${roles.length} roles`;
  const rankSummary = (ranks: RankFilter[]) =>
    !ranks.length
      ? 'All'
      : ranks.length <= 2
        ? ranks.map(rankAbbreviation).join(' + ')
        : `${ranks.length} ranks`;
  const playerRoles = (player: Player) =>
    [player.primaryRole, player.secondaryRole].filter(
      (role, index, roles): role is Role =>
        role !== 'N/A' &&
        coreRoles.includes(role) &&
        roles.indexOf(role) === index,
    );
</script>

<aside class="min-w-0 xl:sticky xl:top-24 xl:self-start">
  <Panel title="Player Pool" accent="purple" bodyClass="p-4">
    <form class="player-pool-controls">
      <label class="player-search-field">
        <span class="sr-only">Search player pool</span>
        <input
          class="ui-input w-full"
          type="search"
          placeholder="Riot ID"
          value={p.searchTerm}
          oninput={(event) =>
            p.onSearchChange((event.currentTarget as HTMLInputElement).value)}
          aria-label="Search player pool by Riot ID"
        />
      </label>

      <div class="filter-toolbar" aria-label="Player pool filters">
        <span class="filter-count">Filters ({activeFilterCount})</span>

        <details class="filter-menu">
          <summary aria-label={`Role filters: ${roleSummary(selectedRoles)}`}>
            <span>Role</span>
            <strong>
              {#if selectedRoles.length === 0}
                All Roles
              {:else if selectedRoles.length <= 2}
                <span class="summary-icons" aria-hidden="true">
                  {#each selectedRoles as role}
                    <span class="summary-role" title={role}
                      ><RoleIcon {role} /></span
                    >
                  {/each}
                </span>
              {:else}
                {selectedRoles.length} roles
              {/if}
            </strong>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="filter-popover" role="group" aria-label="Role filters">
            {#each roleOptions as role}
              <label class="filter-option">
                <input
                  type="checkbox"
                  checked={selectedRoles.includes(role)}
                  aria-label={`Role ${role}`}
                  onchange={(event) => handleRoleToggle(role, event)}
                />
                <span class="filter-role-icon" aria-hidden="true">
                  <RoleIcon {role} />
                </span>
                <span>{role}</span>
              </label>
            {/each}
          </div>
        </details>

        <details class="filter-menu filter-menu--rank">
          <summary aria-label={`Rank filters: ${rankSummary(selectedRanks)}`}>
            <span>Rank</span>
            <strong>
              {#if selectedRanks.length === 0}
                All
              {:else if selectedRanks.length <= 2}
                <span class="summary-icons" aria-hidden="true">
                  {#each selectedRanks as rank}
                    <span class="summary-rank" title={rank}
                      ><RankIcon {rank} /></span
                    >
                  {/each}
                </span>
              {:else}
                {selectedRanks.length} ranks
              {/if}
            </strong>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="filter-popover" role="group" aria-label="Rank filters">
            {#each rankOptions as rank}
              <label class="filter-option filter-option--rank">
                <input
                  type="checkbox"
                  checked={selectedRanks.includes(rank)}
                  aria-label={`Rank ${rank}`}
                  onchange={(event) => handleRankToggle(rank, event)}
                />
                <span class="filter-rank-icon" title={rank} aria-hidden="true">
                  <RankIcon {rank} />
                </span>
                <span class="sr-only">{rankAbbreviation(rank)}</span>
              </label>
            {/each}
          </div>
        </details>

        <button
          type="button"
          class="ui-button ui-button--ghost ui-button--icon ui-button--xs"
          disabled={activeFilterCount === 0}
          onclick={() => {
            p.onRoleChange([]);
            p.onRankChange([]);
          }}
          aria-label="Reset player pool filters"
          title="Reset player pool filters"
        >
          <FunnelX size={15} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>
    </form>

    <div class="pool-summary">
      <span>{displayPlayers.length} players visible</span>
      <strong>Drag to a role slot</strong>
    </div>

    {#if displayPlayers.length === 0}
      <p class="ui-empty-state mt-4 px-4 py-6">
        No players match the current filters.
      </p>
    {:else}
      <ul class="player-pool-list scrollbar-theme">
        {#each displayPlayers as player}
          {@const opggUrl = toOpggUrl(player.riotId)}
          {@const visibleRoles = playerRoles(player)}
          {@const playerName = draftPlayerDisplayName(player)}
          <li>
            <div
              role="group"
              class="player-pool-card"
              aria-label="Drag {playerName}"
              title="Drag {playerName}"
              draggable="true"
              ondragstart={(event) => p.onDragStart(player, event)}
            >
              <div class="player-pool-card__main">
                <p class="player-pool-card__name">{playerName}</p>
                <div class="player-pool-card__meta">
                  <p
                    class="player-pool-card__roles"
                    aria-label={visibleRoles.length
                      ? visibleRoles.join(' - ')
                      : 'No role'}
                  >
                    {#each visibleRoles as role}
                      <span
                        class="player-role-chip"
                        title={role}
                        aria-hidden="true"
                      >
                        <RoleIcon {role} />
                      </span>
                    {/each}
                  </p>
                  {#if opggUrl}
                    <a
                      class="player-pool-opgg"
                      href={opggUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open OP.GG for {playerName}"
                      draggable="false"
                      onclick={(event) => event.stopPropagation()}
                      ondragstart={(event) => event.stopPropagation()}
                    >
                      ↗
                    </a>
                  {/if}
                </div>
              </div>

              {#if player.peakRank}
                <span
                  class={`player-rank-badge ${rankBadgeClasses(player.peakRank)}`}
                  title={player.peakRank}
                  aria-label={player.peakRank}
                >
                  <RankIcon rank={player.peakRank} />
                  <span class="sr-only"
                    >{rankAbbreviation(player.peakRank)}</span
                  >
                </span>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </Panel>
</aside>

<style>
  .player-pool-controls {
    display: grid;
    gap: 0.7rem;
  }

  .player-search-field {
    display: block;
    min-width: 0;
  }

  .filter-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
  }

  .filter-count,
  .filter-menu summary {
    display: inline-flex;
    min-height: 1.8rem;
    align-items: center;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--surface-panel) 72%, transparent);
    padding: 0 0.5rem;
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 800;
  }

  .filter-menu {
    position: relative;
  }

  .filter-menu summary {
    cursor: pointer;
    list-style: none;
    gap: 0.36rem;
  }

  .filter-menu summary::-webkit-details-marker {
    display: none;
  }

  .filter-menu[open] summary,
  .filter-menu summary:hover,
  .filter-menu summary:focus-visible {
    border-color: var(--color-accent);
    background: var(--surface-accent-muted);
    color: var(--text-default);
    outline: none;
  }

  .filter-menu summary strong {
    color: var(--text-default);
    font-weight: 900;
  }

  .summary-icons {
    display: inline-flex;
    align-items: center;
    gap: 0.12rem;
  }

  .summary-role,
  .summary-rank {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .summary-role {
    width: 0.96rem;
    height: 0.96rem;
  }

  .summary-rank {
    width: 1.2rem;
    height: 1.2rem;
  }

  .chevron {
    width: 0.4rem;
    height: 0.4rem;
    border-right: 1.5px solid currentColor;
    border-bottom: 1.5px solid currentColor;
    transform: translateY(-0.12rem) rotate(45deg);
  }

  .filter-popover {
    position: absolute;
    z-index: 40;
    top: calc(100% + 0.35rem);
    left: 0;
    display: grid;
    width: 100%;
    gap: 0.16rem;
    border: 1px solid color-mix(in srgb, var(--color-accent) 34%, transparent);
    border-radius: var(--radius-md);
    background: var(--surface-panel-muted);
    padding: 0.3rem;
    box-shadow: var(--shadow-modal);
  }

  .filter-option {
    display: flex;
    min-height: 1.65rem;
    cursor: pointer;
    align-items: center;
    gap: 0.38rem;
    border-radius: var(--radius-sm);
    padding: 0 0.32rem;
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 850;
  }

  .filter-option:hover,
  .filter-option:has(input:focus-visible) {
    background: var(--surface-accent-muted);
    color: var(--text-default);
  }

  .filter-option input {
    width: 0.78rem;
    height: 0.78rem;
    accent-color: var(--color-accent);
  }

  .filter-role-icon,
  .filter-rank-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .filter-role-icon {
    width: 1rem;
    height: 1rem;
  }

  .filter-rank-icon {
    width: 1.45rem;
    height: 1.45rem;
  }

  .pool-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 1rem;
    border-top: 1px solid var(--border-default);
    padding-top: 0.75rem;
    color: var(--text-muted);
    font-size: 0.75rem;
    font-weight: 650;
  }

  .pool-summary strong {
    color: var(--color-accent-soft);
  }

  .player-pool-list {
    display: grid;
    max-height: 46rem;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
    margin-top: 1rem;
    overflow-y: auto;
  }

  .player-pool-card {
    display: grid;
    min-height: 3.45rem;
    cursor: grab;
    grid-template-columns: minmax(0, 1fr) 2rem;
    align-items: center;
    gap: 0.55rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--surface-panel) 74%, transparent);
    padding: 0.5rem 0.55rem;
  }

  .player-pool-card:hover {
    border-color: color-mix(in srgb, var(--color-accent) 42%, transparent);
    background: var(--surface-accent-muted);
  }

  .player-pool-card__main {
    display: grid;
    min-width: 0;
    gap: 0.38rem;
  }

  .player-pool-card__name {
    overflow: hidden;
    color: var(--text-default);
    font-size: 0.82rem;
    font-weight: 900;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .player-pool-card__meta,
  .player-pool-card__roles {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .player-role-chip,
  .player-pool-opgg {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid color-mix(in srgb, var(--color-accent) 25%, transparent);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--color-accent) 8%, transparent);
    color: var(--color-accent-soft);
  }

  .player-role-chip {
    width: 1.18rem;
    height: 1.18rem;
    padding: 0.22rem;
  }

  .player-pool-opgg {
    width: 1.25rem;
    height: 1.25rem;
    font-size: 0.7rem;
  }

  .player-rank-badge {
    display: inline-flex;
    width: 2rem;
    height: 2rem;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-sm);
    border-width: 1px;
    background: rgba(0, 0, 0, 0.65);
    padding: 0.13rem;
  }

  @media (max-width: 420px) {
    .player-pool-list {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
