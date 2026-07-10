<script lang="ts">
  import type { Role } from '$lib/types/player';
  import {
    inhouseParticipantCounts,
    opggRegionOptions,
    type DraftLobbyState,
    type InhouseParticipantCount,
    type RankBucket,
  } from '$lib/utils/inhouse-draft';
  import InhouseParticipantRow from './InhouseParticipantRow.svelte';
  import RankPointStrip from './RankPointStrip.svelte';

  type RankOption = {
    value: RankBucket;
    label: string;
    shortLabel: string;
  };

  const props = $props<{
    lobby: DraftLobbyState;
    canEdit: boolean;
    showImport: boolean;
    importText: string;
    rankOptions: RankOption[];
    canFindMatch: boolean;
    findTitle: string;
    onClearAll: () => void;
    onResetPositions: () => void;
    onResetLevels: () => void;
    onRegionChange: (region: string) => void;
    onParticipantCountChange: (count: InhouseParticipantCount) => void;
    onToggleImport: () => void;
    onImportTextChange: (value: string) => void;
    onImportSubmit: () => void;
    onRankPointChange: (rankBucket: RankBucket, points: number) => void;
    onNameCommit: (index: number, value: string) => void;
    onRemovePlayer: (lobbyId: string) => void;
    onRoleChange: (lobbyId: string, role: Role) => void;
    onRankChange: (lobbyId: string, rankBucket: RankBucket) => void;
    onFindMatch: () => void;
  }>();

  const lobby = $derived(props.lobby);
  const canEdit = $derived(props.canEdit);
  const showImport = $derived(props.showImport);
  const importText = $derived(props.importText);
  const rankOptions = $derived(props.rankOptions);
  const canFindMatch = $derived(props.canFindMatch);
  const findTitle = $derived(props.findTitle);
  const rowSlots = $derived(Array.from({ length: lobby.participantCount }));
</script>

<section class="inhouse-board" aria-label="Inhouse draft board">
  <header class="inhouse-board-header">
    <div class="inhouse-cleanup" role="group" aria-label="Cleanup actions">
      <span>Clean Ups</span>
      <button
        type="button"
        onclick={props.onClearAll}
        disabled={!canEdit || lobby.players.length === 0}
      >
        All
      </button>
      <button
        type="button"
        onclick={props.onResetPositions}
        disabled={!canEdit || lobby.players.length === 0}
      >
        Positions
      </button>
      <button
        type="button"
        onclick={props.onResetLevels}
        disabled={!canEdit || lobby.players.length === 0}
      >
        Levels
      </button>
    </div>

    <form
      class="inhouse-board-form"
      onsubmit={(event) => {
        event.preventDefault();
        props.onImportSubmit();
      }}
    >
      <div class="inhouse-board-controls">
        <div class="inhouse-control-cluster">
          <label class="inhouse-field">
            <span>Region</span>
            <select
              class="ui-select ui-control--sm"
              value={lobby.opggRegion}
              disabled={!canEdit}
              onchange={(event) =>
                props.onRegionChange((event.target as HTMLSelectElement).value)}
            >
              {#each opggRegionOptions as option}
                <option value={option.value}>{option.label}</option>
              {/each}
            </select>
          </label>

          <label class="inhouse-field inhouse-field--count">
            <span>Participants</span>
            <select
              class="ui-select ui-control--sm"
              id="inhouse-participant-count"
              value={lobby.participantCount}
              disabled={!canEdit}
              onchange={(event) =>
                props.onParticipantCountChange(
                  Number(
                    (event.target as HTMLSelectElement).value,
                  ) as InhouseParticipantCount,
                )}
            >
              {#each inhouseParticipantCounts as count}
                <option value={count}>{count}</option>
              {/each}
            </select>
          </label>

          <button
            type="button"
            class="inhouse-import-button"
            aria-expanded={showImport}
            aria-controls="inhouse-import-panel"
            onclick={props.onToggleImport}
          >
            Import
          </button>
        </div>

        <RankPointStrip
          options={rankOptions}
          rankPoints={lobby.rankPoints}
          {canEdit}
          onRankPointChange={props.onRankPointChange}
        />
      </div>

      {#if showImport}
        <div class="inhouse-lobby-import" id="inhouse-import-panel">
          <label for="inhouse-lobby-import">Lobby Import</label>
          <textarea
            id="inhouse-lobby-import"
            class="ui-textarea"
            placeholder="Player#TAG Player joined the lobby"
            value={importText}
            disabled={!canEdit}
            oninput={(event) =>
              props.onImportTextChange(
                (event.currentTarget as HTMLTextAreaElement).value,
              )}
          ></textarea>
          <button
            type="submit"
            class="inhouse-import-submit"
            disabled={!canEdit || !importText.trim()}
          >
            Import Participants
          </button>
        </div>
      {/if}
    </form>
  </header>

  <div class="inhouse-player-grid-wrap scrollbar-theme">
    <div
      class="inhouse-player-grid"
      role="list"
      aria-label="Inhouse participants"
    >
      <div class="inhouse-player-grid__head" aria-hidden="true">
        <span>Player</span>
        <span>Match</span>
        <span>Position</span>
        <span>Rank</span>
      </div>

      {#each rowSlots as _, index}
        <InhouseParticipantRow
          {index}
          player={lobby.players[index]}
          {canEdit}
          opggRegion={lobby.opggRegion}
          {rankOptions}
          onNameCommit={props.onNameCommit}
          onRemove={props.onRemovePlayer}
          onRoleChange={props.onRoleChange}
          onRankChange={props.onRankChange}
        />
      {/each}
    </div>
  </div>

  <div class="inhouse-find-row">
    <button
      type="button"
      class="inhouse-find-button"
      onclick={props.onFindMatch}
      disabled={!canFindMatch}
      title={findTitle}
    >
      Make Teams
    </button>
  </div>
</section>

<style>
  .inhouse-board {
    --inhouse-board-columns: 270px 92px 230px minmax(500px, 1fr);
    --inhouse-board-min: 1110px;
    --inhouse-gap: 0.45rem;
    --inhouse-rank-columns: repeat(14, minmax(32px, 1fr));
    --inhouse-rank-gap: 0.25rem;
    width: 100%;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: var(--gradient-card), var(--surface-card);
    padding: 0.75rem;
    overflow-x: auto;
    color: var(--text-default);
    box-shadow: var(--shadow-panel);
  }

  .inhouse-board-header {
    display: grid;
    gap: 0.55rem;
    border-bottom: 1px solid var(--border-default);
    padding-bottom: 0.65rem;
  }

  .inhouse-cleanup,
  .inhouse-control-cluster {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .inhouse-cleanup {
    justify-content: flex-start;
  }

  .inhouse-cleanup span,
  .inhouse-field span,
  .inhouse-lobby-import label {
    color: var(--text-muted);
    font-size: 0.72rem;
    font-weight: 900;
    letter-spacing: 0;
    text-transform: uppercase;
  }

  .inhouse-cleanup button,
  .inhouse-board select,
  .inhouse-board textarea,
  .inhouse-board button {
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

  .inhouse-board button:disabled,
  .inhouse-board select:disabled,
  .inhouse-board textarea:disabled {
    cursor: not-allowed;
    opacity: 0.52;
  }

  .inhouse-cleanup button {
    min-height: 1.9rem;
    border: 1px solid rgba(255, 82, 119, 0.24);
    background: rgba(255, 82, 119, 0.08);
    padding: 0 0.65rem;
    color: #ffc0ce;
    font-size: 0.76rem;
    font-weight: 850;
    line-height: 1;
  }

  .inhouse-board-form {
    display: grid;
    gap: 0.6rem;
    overflow-x: visible;
  }

  .inhouse-board-controls {
    display: grid;
    width: 100%;
    min-width: var(--inhouse-board-min);
    grid-template-columns: var(--inhouse-board-columns);
    align-items: end;
    gap: var(--inhouse-gap);
  }

  .inhouse-control-cluster {
    grid-column: 1 / 4;
    align-items: end;
  }

  .inhouse-field {
    display: grid;
    gap: 0.25rem;
  }

  .inhouse-field select {
    height: 2.35rem;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: #f4f7fb;
    padding: 0 0.65rem;
    color: #17202d;
    font-size: 1rem;
    font-weight: 800;
  }

  .inhouse-field:not(.inhouse-field--count) select {
    width: 6.5rem;
  }

  .inhouse-field--count select {
    width: 5.6rem;
  }

  .inhouse-board .inhouse-import-button,
  .inhouse-board .inhouse-find-button {
    border: 1px solid color-mix(in srgb, var(--color-accent) 38%, transparent);
    background: var(--color-accent);
    color: #000000;
    font-weight: 950;
    line-height: 1;
    box-shadow: var(--shadow-accent);
  }

  .inhouse-board .inhouse-import-button:not(:disabled):hover,
  .inhouse-board .inhouse-find-button:not(:disabled):hover,
  .inhouse-board .inhouse-import-submit:not(:disabled):hover {
    border-color: rgba(205, 211, 248, 0.28);
    background: transparent;
    color: var(--text-inverse);
    box-shadow:
      0 8px 20px rgba(0, 0, 0, 0.22),
      inset 0 0 0 1px rgba(255, 255, 255, 0.04);
  }

  .inhouse-board .inhouse-import-button {
    height: 2.35rem;
    padding: 0 1rem;
  }

  .inhouse-board .inhouse-import-button[aria-expanded='true'] {
    border-color: color-mix(in srgb, var(--color-accent) 58%, transparent);
    background: var(--surface-accent-muted);
    color: var(--text-inverse);
    box-shadow: none;
  }

  .inhouse-lobby-import {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-column: 1 / -1;
    gap: 0.55rem;
    min-width: var(--inhouse-board-min);
    padding-top: 0.2rem;
  }

  .inhouse-lobby-import label {
    grid-column: 1;
  }

  .inhouse-lobby-import textarea {
    height: 8.25rem;
    min-height: 7rem;
    max-height: 14rem;
    resize: vertical;
    border: 1px solid rgba(255, 255, 255, 0.22);
    border-radius: 5px;
    background: rgba(244, 247, 251, 0.96);
    padding: 0.55rem 0.65rem;
    color: #17202d;
    font: inherit;
    font-size: 0.92rem;
    font-weight: 700;
    line-height: 1.35;
  }

  .inhouse-lobby-import textarea::placeholder {
    color: rgba(23, 32, 45, 0.5);
  }

  .inhouse-board .inhouse-import-submit {
    align-self: end;
    justify-self: start;
    min-height: 2.35rem;
    border: 1px solid color-mix(in srgb, var(--color-accent) 38%, transparent);
    background: var(--color-accent);
    padding: 0 0.85rem;
    color: #000000;
    font-weight: 950;
    box-shadow: var(--shadow-accent);
  }

  .inhouse-field select:focus,
  .inhouse-lobby-import textarea:focus {
    border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--color-accent) 24%, transparent),
      0 0 18px color-mix(in srgb, var(--color-accent) 12%, transparent);
    outline: none;
  }

  .inhouse-player-grid-wrap {
    overflow-x: visible;
    padding-top: 0.75rem;
  }

  .inhouse-player-grid {
    display: grid;
    width: 100%;
    min-width: var(--inhouse-board-min);
    grid-template-columns: minmax(0, 1fr);
    gap: 0.18rem;
  }

  .inhouse-player-grid__head {
    display: grid;
    grid-template-columns: var(--inhouse-board-columns);
    align-items: center;
    gap: var(--inhouse-gap);
    padding: 0 0.45rem;
    color: var(--text-muted);
    font-size: 0.68rem;
    font-weight: 950;
    text-transform: uppercase;
  }

  .inhouse-find-row {
    display: flex;
    justify-content: center;
    padding: 0.9rem 0 0.15rem;
  }

  .inhouse-find-button {
    min-width: 11rem;
    min-height: 2.75rem;
    padding: 0 1.6rem;
    font-size: 0.95rem;
  }

  @media (max-width: 1280px) {
    .inhouse-cleanup,
    .inhouse-control-cluster {
      justify-content: center;
    }
  }

  @media (max-width: 720px) {
    .inhouse-board {
      width: 100%;
      padding: 0.6rem;
    }

    .inhouse-cleanup,
    .inhouse-control-cluster {
      width: 100%;
      justify-content: center;
    }

    .inhouse-board-form {
      overflow-x: visible;
    }

    .inhouse-board-controls {
      grid-template-columns: var(--inhouse-board-columns);
      min-width: var(--inhouse-board-min);
    }

    .inhouse-control-cluster {
      grid-column: 1 / 4;
      width: auto;
    }

    .inhouse-control-cluster > *,
    .inhouse-field select,
    .inhouse-import-button {
      flex: 1 1 8rem;
    }

    .inhouse-lobby-import {
      min-width: 0;
    }

    .inhouse-lobby-import label {
      text-align: center;
    }
  }
</style>
