<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import type { Player, Role } from '$lib/types/player';
  import type { Team } from '$lib/utils/teams';
  import InhouseMatchTeam from './InhouseMatchTeam.svelte';
  import RiotTournamentPanel from './RiotTournamentPanel.svelte';

  type MatchSwapTarget = { teamIndex: number; role: Role };

  const p = $props<{
    teams: Team[];
    collectionId?: string;
    canCreateTournament?: boolean;
    opggRegion: string;
    copyStatus: string;
    onClose: () => void;
    onCopy: () => void;
    onRebalance: () => void;
    onSwap: (source: MatchSwapTarget, target: MatchSwapTarget) => void;
    canSaveForScreenshots?: boolean;
    saveRunning?: boolean;
    saveStatus?: string;
    saveError?: string;
    onSaveForScreenshots?: () => void;
  }>();

  let selectedSwap = $state<MatchSwapTarget | null>(null);

  function handlePlayerSelect(
    teamIndex: number,
    role: Role,
    player: Player | null,
  ) {
    if (!player) return;
    const target = { teamIndex, role };
    if (selectedSwap?.teamIndex === teamIndex && selectedSwap.role === role) {
      selectedSwap = null;
      return;
    }
    if (!selectedSwap || selectedSwap.teamIndex === teamIndex) {
      selectedSwap = target;
      return;
    }
    p.onSwap(selectedSwap, target);
    selectedSwap = null;
  }

  $effect(() => {
    if (!selectedSwap) return;
    if (!p.teams[selectedSwap.teamIndex]?.slots[selectedSwap.role]) {
      selectedSwap = null;
    }
  });
</script>

<ModalShell
  open={true}
  title="Get ready for next battle!"
  description="Select players on opposite teams to swap exact slots."
  onClose={p.onClose}
  initialFocus="#copy-inhouse-match"
  class="max-w-[76rem]"
>
  <div class="inhouse-match-modal__teams">
    {#each p.teams as team, index}
      <InhouseMatchTeam
        {team}
        teamIndex={index}
        opggRegion={p.opggRegion}
        {selectedSwap}
        onSelect={(role, player) => handlePlayerSelect(index, role, player)}
      />
      {#if index === 0 && p.teams.length > 1}
        <div class="inhouse-match-modal__vs" aria-hidden="true">VS</div>
      {/if}
    {/each}
  </div>

  {#if p.canCreateTournament && p.collectionId}
    <RiotTournamentPanel
      collectionId={p.collectionId}
      teams={p.teams}
      region={p.opggRegion}
    />
  {/if}

  {#snippet actions()}
    <div class="match-actions">
      {#if p.copyStatus}
        <Notice tone="success" role="status" class="py-2">
          {p.copyStatus}
        </Notice>
      {/if}
      <div class="match-actions__buttons">
        {#if p.canSaveForScreenshots}
          <button
            type="button"
            class="ui-button"
            onclick={p.onSaveForScreenshots}
            disabled={p.saveRunning}
          >
            {p.saveRunning ? 'Saving...' : 'Save for Screenshots'}
          </button>
        {/if}
        <button
          id="copy-inhouse-match"
          type="button"
          class="ui-button ui-button--secondary"
          onclick={p.onCopy}
        >
          Copy to share
        </button>
        <button type="button" class="ui-button" onclick={p.onRebalance}>
          Rebalance
        </button>
        <button
          type="button"
          class="ui-button ui-button--ghost"
          onclick={p.onClose}
        >
          Close
        </button>
      </div>
    </div>
    {#if p.saveError}
      <Notice tone="danger" role="alert" class="w-full py-2">
        {p.saveError}
      </Notice>
    {:else if p.saveStatus}
      <Notice tone="success" role="status" class="w-full py-2">
        {p.saveStatus}
      </Notice>
    {/if}
  {/snippet}
</ModalShell>

<style>
  .inhouse-match-modal__teams {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 5.5rem minmax(0, 1fr);
    align-items: center;
    gap: 1rem;
  }

  .inhouse-match-modal__vs {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--color-danger);
    font-size: clamp(2.5rem, 5vw, 4.5rem);
    font-weight: 950;
    line-height: 1;
    text-shadow:
      2px 2px 0 color-mix(in srgb, var(--color-accent) 35%, transparent),
      0 0 26px color-mix(in srgb, var(--color-danger) 22%, transparent);
  }

  .match-actions {
    display: flex;
    width: 100%;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .match-actions__buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  @media (max-width: 720px) {
    .inhouse-match-modal__teams {
      grid-template-columns: minmax(0, 1fr);
    }

    .inhouse-match-modal__vs {
      font-size: 2.2rem;
    }
  }
</style>
