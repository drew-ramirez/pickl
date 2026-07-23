<script lang="ts">
  import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
  import type { Role } from '$lib/types/player';
  import { coreRoles } from '$lib/utils/teams';
  import type { DraftLobbyPlayer, RankBucket } from '$lib/utils/inhouse-draft';
  import { lobbyPlayerRoles } from '$lib/utils/inhouse-draft';
  import { toOpggUrl } from '$lib/utils/riot-links';

  type RankOption = {
    value: RankBucket;
    label: string;
    shortLabel: string;
  };

  const props = $props<{
    index: number;
    player?: DraftLobbyPlayer;
    canEdit: boolean;
    opggRegion: string;
    rankOptions: RankOption[];
    onNameCommit: (index: number, value: string) => void;
    onRemove: (lobbyId: string) => void;
    onRoleChange: (lobbyId: string, role: Role) => void;
    onRankChange: (lobbyId: string, rankBucket: RankBucket) => void;
  }>();

  const index = $derived(props.index);
  const player = $derived(props.player);
  const canEdit = $derived(props.canEdit);
  const opggRegion = $derived(props.opggRegion);
  const rankOptions = $derived(props.rankOptions);
  const onNameCommit = $derived(props.onNameCommit);
  const onRemove = $derived(props.onRemove);
  const onRoleChange = $derived(props.onRoleChange);
  const onRankChange = $derived(props.onRankChange);

  function playerName(candidate: DraftLobbyPlayer) {
    return (
      candidate.displayName || candidate.twitchUsername || candidate.riotId
    );
  }

  function defaultPlayerName() {
    return `Player ${index + 1}`;
  }

  function isPlaceholderPlayer(candidate: DraftLobbyPlayer) {
    const fallback = defaultPlayerName();
    return (
      candidate.lobbyId === `placeholder-${index + 1}` &&
      playerName(candidate) === fallback
    );
  }

  function playerInputValue(candidate: DraftLobbyPlayer) {
    return isPlaceholderPlayer(candidate) ? '' : playerName(candidate);
  }

  function playerLabel(candidate: DraftLobbyPlayer) {
    return playerInputValue(candidate) || defaultPlayerName();
  }

  function playerRankBucket(candidate: DraftLobbyPlayer): RankBucket {
    return rankOptions.some(
      (option: RankOption) => option.value === candidate.rankBucket,
    )
      ? candidate.rankBucket
      : 'Unranked';
  }

  function playerHasRole(candidate: DraftLobbyPlayer, role: Role) {
    return lobbyPlayerRoles(candidate).includes(role);
  }

  function commit(event: Event) {
    onNameCommit(index, (event.currentTarget as HTMLInputElement).value);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    onNameCommit(index, (event.currentTarget as HTMLInputElement).value);
    (event.currentTarget as HTMLInputElement).blur();
  }
</script>

{#if player}
  {@const opggUrl = toOpggUrl(player.riotId, opggRegion)}
  <article class="inhouse-player-row" role="listitem">
    <div class="inhouse-player-cell">
      <label class="inhouse-player-input" for={`inhouse-player-${index}`}>
        <span class="sr-only">Player {index + 1}</span>
        <input
          id={`inhouse-player-${index}`}
          type="text"
          value={playerInputValue(player)}
          placeholder={defaultPlayerName()}
          disabled={!canEdit}
          autocomplete="off"
          spellcheck="false"
          onblur={commit}
          onkeydown={handleKeydown}
        />
      </label>
      <div class="inhouse-player-tools">
        {#if opggUrl}
          <a
            href={opggUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open OP.GG for ${playerLabel(player)}`}
          >
            OP
          </a>
        {/if}
        <button
          type="button"
          aria-label={`Remove ${playerLabel(player)}`}
          disabled={!canEdit}
          onclick={() => onRemove(player.lobbyId)}
        >
          X
        </button>
      </div>
    </div>

    <span
      class:inhouse-match-chip={true}
      class:is-matched={player.source === 'known'}
      class:is-verified={player.source === 'verified'}
    >
      {player.source === 'known'
        ? 'Matched'
        : player.source === 'verified'
          ? 'Verified'
          : 'Guest'}
    </span>

    <div
      class="inhouse-role-tiles"
      role="group"
      aria-label={`Positions for ${playerLabel(player)}`}
    >
      {#each coreRoles as role}
        <button
          type="button"
          class:active={playerHasRole(player, role)}
          aria-pressed={playerHasRole(player, role)}
          aria-label={`${role} position`}
          disabled={!canEdit}
          title={`${role} position`}
          onclick={() => onRoleChange(player.lobbyId, role)}
        >
          <span class="inhouse-role-icon" aria-hidden="true">
            <RoleIcon {role} />
          </span>
        </button>
      {/each}
    </div>

    <div
      class="inhouse-rank-tiles"
      role="group"
      aria-label={`Rank bucket for ${playerLabel(player)}`}
    >
      {#each rankOptions as option}
        <button
          type="button"
          class:active={playerRankBucket(player) === option.value}
          aria-pressed={playerRankBucket(player) === option.value}
          aria-label={option.label}
          disabled={!canEdit}
          title={option.label}
          onclick={() => onRankChange(player.lobbyId, option.value)}
        >
          {option.shortLabel}
        </button>
      {/each}
    </div>
  </article>
{:else}
  <article class="inhouse-player-row is-empty" role="listitem">
    <div class="inhouse-player-cell">
      <label
        class="inhouse-player-input inhouse-player-input--empty"
        for={`inhouse-player-${index}`}
      >
        <span class="sr-only">Player {index + 1}</span>
        <input
          id={`inhouse-player-${index}`}
          type="text"
          value=""
          placeholder={defaultPlayerName()}
          disabled={!canEdit}
          autocomplete="off"
          spellcheck="false"
          onblur={commit}
          onkeydown={handleKeydown}
        />
      </label>
    </div>

    <span class="inhouse-match-chip">Not Found</span>

    <div class="inhouse-role-tiles" aria-hidden="true">
      {#each coreRoles as role}
        <button type="button" disabled title={role}>
          <span class="inhouse-role-icon">
            <RoleIcon {role} />
          </span>
        </button>
      {/each}
    </div>

    <div class="inhouse-rank-tiles" aria-hidden="true">
      {#each rankOptions as option}
        <button type="button" disabled title={option.label}>
          {option.shortLabel}
        </button>
      {/each}
    </div>
  </article>
{/if}

<style>
  .inhouse-player-row {
    display: grid;
    width: 100%;
    min-height: 52px;
    grid-template-columns: var(--inhouse-board-columns);
    align-items: center;
    gap: var(--inhouse-gap);
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.025);
    padding: 0.3rem 0;
    box-shadow: none;
  }

  .inhouse-player-row:hover {
    background: rgba(255, 255, 255, 0.055);
  }

  .inhouse-player-row.is-empty {
    background: rgba(255, 255, 255, 0.018);
  }

  .inhouse-player-cell {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
  }

  .inhouse-player-input {
    display: grid;
    min-width: 0;
    height: 2.35rem;
    align-content: center;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 6px;
    background: rgba(244, 247, 251, 0.97);
    padding: 0 0.7rem;
    color: #17202d;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.16);
  }

  .inhouse-player-input input {
    width: 100%;
    min-width: 0;
    border: 0;
    background: transparent;
    color: #17202d;
    font: inherit;
    font-size: 0.95rem;
    font-weight: 850;
    outline: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .inhouse-player-input input::placeholder {
    color: rgba(23, 32, 45, 0.56);
  }

  .inhouse-player-input input:disabled {
    cursor: not-allowed;
    opacity: 0.52;
  }

  .inhouse-player-input--empty {
    color: rgba(23, 32, 45, 0.7);
  }

  .inhouse-player-tools {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .inhouse-player-tools a,
  .inhouse-player-tools button,
  .inhouse-role-tiles button,
  .inhouse-rank-tiles button {
    border-radius: 5px;
    font: inherit;
    letter-spacing: 0;
    transition:
      border-color 150ms ease,
      background-color 150ms ease,
      color 150ms ease,
      box-shadow 150ms ease,
      filter 150ms ease;
  }

  .inhouse-player-tools a,
  .inhouse-player-tools button {
    display: inline-flex;
    width: 2rem;
    height: 2rem;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-default);
    background: var(--surface-panel-muted);
    color: var(--text-default);
    font-size: 0.68rem;
    font-weight: 950;
    text-decoration: none;
  }

  .inhouse-player-tools button {
    border-color: rgba(255, 82, 119, 0.26);
    color: #ffc0ce;
  }

  .inhouse-match-chip {
    display: inline-flex;
    height: 2.35rem;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-default);
    border-radius: 7px;
    background: var(--surface-panel-muted);
    color: var(--text-muted);
    font-size: 0.78rem;
    font-weight: 900;
  }

  .inhouse-match-chip.is-matched {
    border-color: rgba(94, 227, 161, 0.32);
    background: rgba(94, 227, 161, 0.1);
    color: #5ee3a1;
  }

  .inhouse-match-chip.is-verified {
    border-color: color-mix(in srgb, var(--color-accent) 55%, transparent);
    background: color-mix(in srgb, var(--color-accent) 12%, transparent);
    color: var(--color-accent-soft);
  }

  .inhouse-role-tiles,
  .inhouse-rank-tiles {
    display: grid;
    align-items: center;
    gap: 0.4rem;
  }

  .inhouse-role-tiles {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }

  .inhouse-rank-tiles {
    grid-template-columns: var(--inhouse-rank-columns);
    gap: var(--inhouse-rank-gap);
  }

  .inhouse-role-tiles button,
  .inhouse-rank-tiles button {
    height: 2.35rem;
    border: 1px solid var(--border-default);
    background: var(--surface-panel-muted);
    color: var(--text-default);
    font-size: 0.78rem;
    font-weight: 900;
    line-height: 1;
  }

  .inhouse-role-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  .inhouse-role-icon {
    width: 1.2rem;
    height: 1.2rem;
  }

  .inhouse-rank-tiles button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(244, 247, 251, 0.98);
    color: #243040;
    font-size: 0.82rem;
  }

  .inhouse-role-tiles button.active,
  .inhouse-rank-tiles button.active {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    background: var(--color-accent);
    color: #000000;
    box-shadow: var(--shadow-accent);
  }

  .inhouse-role-tiles button.active :global(.draft-role-icon) {
    filter: brightness(0);
  }

  .inhouse-player-tools button:disabled,
  .inhouse-role-tiles button:disabled,
  .inhouse-rank-tiles button:disabled {
    cursor: not-allowed;
    opacity: 0.52;
  }
</style>
