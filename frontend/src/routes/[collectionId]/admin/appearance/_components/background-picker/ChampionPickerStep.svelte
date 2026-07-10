<script lang="ts">
  import type { ChampionOption } from './types';

  const p = $props<{
    champions: ChampionOption[];
    search: string;
    loading: boolean;
    onSearch: (value: string) => void;
    onChoose: (champion: ChampionOption) => void;
  }>();
</script>

<div class="space-y-4">
  <label class="ui-label">
    Champion search
    <input
      class="ui-input"
      type="search"
      placeholder="Lux, Ahri, Jinx..."
      value={p.search}
      oninput={(event) =>
        p.onSearch((event.currentTarget as HTMLInputElement).value)}
    />
  </label>

  {#if p.loading}
    <p class="text-sm text-[var(--text-muted)]">Loading champions...</p>
  {:else}
    <div
      class="grid max-h-[min(48dvh,24rem)] gap-2 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
    >
      {#each p.champions as champion}
        <button
          type="button"
          class="champion-option"
          onclick={() => p.onChoose(champion)}
        >
          <img
            src={champion.squareUrl}
            alt=""
            width="40"
            height="40"
            loading="lazy"
            decoding="async"
          />
          <span>
            <strong>{champion.name}</strong>
            <small>{champion.alias}</small>
          </span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .champion-option {
    display: flex;
    min-height: 3.5rem;
    align-items: center;
    gap: 0.75rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: var(--surface-panel-muted);
    padding: 0.625rem;
    text-align: left;
    transition: border-color 150ms ease;
  }

  .champion-option:hover {
    border-color: var(--color-accent);
  }

  .champion-option img {
    width: 2.5rem;
    height: 2.5rem;
    flex: none;
    border-radius: var(--radius-md);
    object-fit: cover;
  }

  .champion-option strong,
  .champion-option small {
    display: block;
  }

  .champion-option strong {
    color: var(--text-default);
    font-size: 0.875rem;
  }

  .champion-option small {
    color: var(--text-subtle);
    font-size: 0.75rem;
  }
</style>
