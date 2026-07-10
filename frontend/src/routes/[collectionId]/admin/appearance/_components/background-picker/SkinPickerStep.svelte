<script lang="ts">
  import type { ChampionOption, SkinOption } from './types';

  const p = $props<{
    champion: ChampionOption;
    skins: SkinOption[];
    loading: boolean;
    onBack: () => void;
    onChoose: (skin: SkinOption) => void;
  }>();
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between gap-3">
    <div>
      <p class="text-sm font-semibold text-[var(--text-default)]">
        {p.champion.name}
      </p>
      <p class="text-xs text-[var(--text-muted)]">Choose a skin.</p>
    </div>
    <button type="button" class="ui-button ui-button--ghost" onclick={p.onBack}>
      Back
    </button>
  </div>

  {#if p.loading}
    <p class="text-sm text-[var(--text-muted)]">Loading skins...</p>
  {:else}
    <div
      class="grid max-h-[min(50dvh,26rem)] gap-3 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
    >
      {#each p.skins as skin}
        <button
          type="button"
          class="skin-option"
          onclick={() => p.onChoose(skin)}
        >
          {#if skin.tileUrl}
            <img
              src={skin.tileUrl}
              alt=""
              width="308"
              height="168"
              loading="lazy"
              decoding="async"
            />
          {/if}
          <span>{skin.name}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .skin-option {
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: var(--surface-panel-muted);
    text-align: left;
    transition: border-color 150ms ease;
  }

  .skin-option:hover {
    border-color: var(--color-accent);
  }

  .skin-option img {
    width: 100%;
    height: 7rem;
    object-fit: cover;
  }

  .skin-option span {
    display: block;
    padding: 0.5rem 0.75rem;
    color: var(--text-default);
    font-size: 0.875rem;
    font-weight: 650;
  }
</style>
