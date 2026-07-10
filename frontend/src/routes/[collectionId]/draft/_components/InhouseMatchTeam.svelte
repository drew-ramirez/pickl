<script lang="ts">
  import RankIcon from '$lib/components/draft/RankIcon.svelte';
  import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
  import type { Player, Role } from '$lib/types/player';
  import {
    lobbyPlayerRoles,
    rankBucketOptions,
    type RankBucket,
  } from '$lib/utils/inhouse-draft';
  import { toOpggMultiUrl } from '$lib/utils/riot-links';
  import { coreRoles, type Team } from '$lib/utils/teams';

  type ModalPlayer = Player &
    Partial<{
      displayName: string;
      rankBucket: RankBucket;
      draftPoints: number;
    }>;

  type SwapTarget = { teamIndex: number; role: Role };

  const p = $props<{
    team: Team;
    teamIndex: number;
    opggRegion: string;
    selectedSwap: SwapTarget | null;
    onSelect: (role: Role, player: Player | null) => void;
  }>();

  const asPlayer = (player: unknown): ModalPlayer | null =>
    player && typeof player === 'object' ? (player as ModalPlayer) : null;
  const playerName = (player: ModalPlayer) =>
    player.displayName || player.twitchUsername || player.riotId;
  const draftPoints = (player: ModalPlayer | null) => {
    const points = Number(player?.draftPoints ?? 0);
    return Number.isFinite(points) ? points : 0;
  };
  const rankBucket = (player: ModalPlayer | null): RankBucket => {
    const value = player?.rankBucket;
    return rankBucketOptions.some((option) => option.value === value)
      ? value!
      : 'Unranked';
  };
  const visibleRoles = (player: ModalPlayer | null, assignedRole: Role) =>
    [assignedRole, ...(player ? lobbyPlayerRoles(player) : [])].filter(
      (role, index, roles): role is Role =>
        role !== 'N/A' &&
        coreRoles.includes(role) &&
        roles.indexOf(role) === index,
    );
  const isSelected = (role: Role) =>
    p.selectedSwap?.teamIndex === p.teamIndex && p.selectedSwap.role === role;
  const actionLabel = (role: Role, player: ModalPlayer | null) => {
    if (!player) return 'Open slot';
    const name = playerName(player);
    if (isSelected(role)) return `Clear ${name} swap selection`;
    if (!p.selectedSwap || p.selectedSwap.teamIndex === p.teamIndex) {
      return `Select ${name} for swap`;
    }
    return `Swap selected player with ${name}`;
  };
  const teamPoints = $derived(
    coreRoles.reduce(
      (sum, role) => sum + draftPoints(asPlayer(p.team.slots[role])),
      0,
    ),
  );
  const opggUrl = $derived(toOpggMultiUrl(p.team, p.opggRegion));
</script>

<section
  class:team-card--blue={p.teamIndex === 0}
  class:team-card--red={p.teamIndex !== 0}
  class="team-card"
>
  <header class="team-card__header"><strong>{p.team.name}</strong></header>

  <div class="team-card__players">
    {#each coreRoles as role}
      {@const player = asPlayer(p.team.slots[role])}
      {@const bucket = rankBucket(player)}
      {@const rankOption = rankBucketOptions.find(
        (option) => option.value === bucket,
      )}
      <div class:is-open={!player} class="modal-player">
        <button
          type="button"
          class:is-selected={isSelected(role)}
          class="modal-player__plate"
          disabled={!player}
          title={actionLabel(role, player)}
          aria-label={actionLabel(role, player)}
          aria-pressed={player ? isSelected(role) : undefined}
          onclick={() => p.onSelect(role, player)}
        >
          <span class="modal-player__name">
            {player ? playerName(player) : 'Open'}
          </span>
          <span class="modal-player__roles">
            {#if player}
              {#each visibleRoles(player, role) as visibleRole}
                <span
                  class:assigned={visibleRole === role}
                  title={visibleRole}
                  aria-hidden="true"
                >
                  <RoleIcon role={visibleRole} />
                </span>
              {/each}
            {:else}
              <span class="is-empty" title={role} aria-hidden="true">
                <RoleIcon {role} />
              </span>
            {/if}
          </span>
          <em
            class="modal-player__rank"
            aria-label={player
              ? `${rankOption?.label ?? bucket}, ${draftPoints(player)} points`
              : 'Open rank slot'}
          >
            {#if player}
              <span class="modal-player__rank-icon" aria-hidden="true">
                <RankIcon rank={bucket} />
              </span>
              <span>{draftPoints(player)}</span>
            {:else}
              --
            {/if}
          </em>
        </button>
      </div>
    {/each}
  </div>

  <footer class="team-card__footer">
    <div class="team-card__roles" aria-label={`${p.team.name} assigned roles`}>
      {#each coreRoles as role}
        <span
          class:active={Boolean(p.team.slots[role])}
          title={role}
          aria-hidden="true"
        >
          <RoleIcon {role} />
        </span>
      {/each}
    </div>
    <strong>{teamPoints}</strong>
    {#if opggUrl}
      <a
        class="team-card__opgg"
        href={opggUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open OP.GG multi-search for ${p.team.name}`}
      >
        OP.GG
      </a>
    {/if}
  </footer>
</section>

<style>
  .team-card {
    --match-name-bg: #f5f7fb;
    --match-name-text: #202532;
    --match-rank-bg: #ffd24a;
    --match-rank-text: #24210f;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--surface-panel) 80%, transparent);
    box-shadow: var(--shadow-panel);
  }

  .team-card--blue {
    border-color: var(--color-info);
  }

  .team-card--red {
    border-color: color-mix(
      in srgb,
      var(--color-danger) 34%,
      var(--border-default)
    );
  }

  .team-card__header {
    border-bottom: 1px solid var(--border-default);
    background: var(--gradient-section-header), var(--surface-panel-muted);
    padding: 0.75rem;
  }

  .team-card__header strong {
    color: var(--text-inverse);
  }

  .team-card__players {
    display: grid;
    gap: 0.72rem;
    padding: 0.85rem 0.85rem 0.7rem;
  }

  .modal-player {
    min-height: 2.75rem;
  }

  .modal-player.is-open {
    opacity: 0.56;
  }

  .modal-player__plate {
    display: grid;
    width: 100%;
    min-width: 0;
    min-height: 2.85rem;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 0.42rem;
    overflow: hidden;
    border: 1px solid rgba(0, 0, 0, 0.14);
    border-radius: var(--radius-sm);
    background: var(--match-name-bg);
    padding: 0.28rem 0.35rem 0.28rem 0.75rem;
    color: var(--match-name-text);
    text-align: left;
    font-weight: 900;
  }

  .modal-player__plate:not(:disabled):hover,
  .modal-player__plate:not(:disabled):focus-visible,
  .modal-player__plate.is-selected {
    border-color: var(--color-info);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-info) 42%, transparent);
    outline: none;
  }

  .modal-player__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .modal-player__roles,
  .team-card__roles {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .modal-player__roles span,
  .team-card__roles span {
    display: inline-flex;
    width: 2rem;
    height: 2rem;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--color-accent);
    border-radius: var(--radius-sm);
    background: var(--color-accent);
    color: var(--surface-page);
  }

  .modal-player__roles span:not(.assigned),
  .team-card__roles span:not(.active) {
    border-color: var(--border-default);
    background: var(--surface-panel-strong);
    color: var(--text-subtle);
  }

  .modal-player__roles span :global(.draft-role-icon),
  .team-card__roles span :global(.draft-role-icon) {
    width: 1.08rem;
    height: 1.08rem;
  }

  .modal-player__rank {
    display: inline-flex;
    height: 2.15rem;
    min-width: 4.25rem;
    align-items: center;
    justify-content: center;
    gap: 0.28rem;
    border-radius: var(--radius-sm);
    background: var(--match-rank-bg);
    padding: 0 0.34rem;
    color: var(--match-rank-text);
    font-size: 0.82rem;
    font-style: normal;
  }

  .modal-player__rank-icon {
    display: inline-flex;
    width: 1.45rem;
    height: 1.45rem;
  }

  .team-card__footer {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 0.65rem;
    padding: 0 0.85rem 0.85rem;
  }

  .team-card__footer > strong {
    color: var(--text-inverse);
  }

  .team-card__opgg {
    display: inline-flex;
    min-height: 2rem;
    align-items: center;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--surface-accent-muted);
    padding: 0 0.65rem;
    color: var(--text-default);
    font-size: 0.76rem;
    font-weight: 900;
  }

  @media (max-width: 720px) {
    .modal-player__plate {
      grid-template-columns: minmax(0, 1fr);
    }

    .modal-player__roles,
    .modal-player__rank {
      justify-self: start;
    }
  }
</style>
