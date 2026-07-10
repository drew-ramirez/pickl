<script lang="ts">
  import {
    treatmentForArtMode,
    type CollectionTheme,
  } from '$lib/types/collection-theme';

  const p = $props<{
    collectionName: string;
    theme: CollectionTheme | null;
  }>();

  const treatment = $derived(
    p.theme?.ambientTreatment ??
      (p.theme ? treatmentForArtMode(p.theme.artMode) : 'full-scene'),
  );
  const cssImage = (url: string | null | undefined) =>
    url ? `url("${url}")` : 'none';
</script>

<div
  class={`appearance-preview ${
    p.theme
      ? treatment === 'side-ghosts'
        ? 'appearance-preview--centered'
        : 'appearance-preview--full-scene'
      : 'appearance-preview--default'
  }`}
  style={p.theme
    ? `--appearance-ambient: ${cssImage(p.theme.ambientImageUrl)};`
    : undefined}
  aria-hidden="true"
>
  {#if p.theme}
    {#if treatment === 'side-ghosts'}
      <div
        class="appearance-preview__ghost appearance-preview__ghost-left"
      ></div>
      <div
        class="appearance-preview__ghost appearance-preview__ghost-right"
      ></div>
    {:else}
      <div class="appearance-preview__ambient"></div>
    {/if}
  {/if}

  <div class="appearance-preview__wash"></div>
  <div class="appearance-preview__dashboard">
    <div class="appearance-preview__chrome">
      <h3>{p.collectionName} Dashboard</h3>
      <div class="appearance-preview__select">All Games</div>
    </div>

    <div class="appearance-preview__tabs">
      <span class="is-active">Overview</span>
      <span>Players</span>
      <span>Champions</span>
      <span>Matches</span>
      <span>Manage</span>
    </div>

    <div class="appearance-preview__panel">
      <div class="appearance-preview__panel-title">
        {p.collectionName} Overview
      </div>
      <div class="appearance-preview__stats">
        <div><span>Games Played</span><strong>27</strong></div>
        <div><span>Average KDA</span><strong>3.1</strong></div>
        <div><span>Kill Spread</span><strong>16.3</strong></div>
      </div>
    </div>
  </div>
</div>

<style>
  .appearance-preview {
    position: relative;
    min-height: 16rem;
    isolation: isolate;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background:
      linear-gradient(
        135deg,
        color-mix(in srgb, var(--color-accent) 8%, transparent),
        transparent 44%
      ),
      #05070d;
  }

  .appearance-preview__ambient,
  .appearance-preview__ghost,
  .appearance-preview__wash {
    position: absolute;
    pointer-events: none;
  }

  .appearance-preview__ambient {
    inset: 0;
    background:
      linear-gradient(
        90deg,
        rgba(5, 7, 13, 0.48) 0%,
        rgba(5, 7, 13, 0.32) 16%,
        rgba(5, 7, 13, 0.46) 34%,
        rgba(5, 7, 13, 0.5) 66%,
        rgba(5, 7, 13, 0.32) 84%,
        rgba(5, 7, 13, 0.48) 100%
      ),
      linear-gradient(180deg, rgba(5, 7, 13, 0.04), rgba(5, 7, 13, 0.64)),
      var(--appearance-ambient);
    background-position: center;
    background-size: cover;
    filter: grayscale(85%) saturate(45%) contrast(110%) blur(1px);
    opacity: 0.64;
  }

  .appearance-preview__ghost {
    top: 1rem;
    bottom: 0;
    width: 52%;
    background-image: var(--appearance-ambient);
    background-repeat: no-repeat;
    background-position: center top;
    background-size: auto 15rem;
    filter: grayscale(100%) saturate(35%) contrast(110%) blur(1px);
    opacity: 0.32;
  }

  .appearance-preview__ghost-left {
    left: -4rem;
    mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
  }

  .appearance-preview__ghost-right {
    right: -4rem;
    transform: scaleX(-1);
    mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
  }

  .appearance-preview__wash {
    inset: 0;
    z-index: 1;
    background:
      linear-gradient(
        180deg,
        rgba(5, 7, 13, 0.36),
        rgba(5, 7, 13, 0.18) 42%,
        rgba(5, 7, 13, 0.5)
      ),
      radial-gradient(
        ellipse at 50% 0%,
        rgba(139, 92, 246, 0.08),
        transparent 42%
      );
  }

  .appearance-preview__dashboard {
    position: relative;
    z-index: 2;
    display: grid;
    gap: 0.75rem;
    padding: 0.9rem;
  }

  .appearance-preview__chrome {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .appearance-preview__chrome h3 {
    min-width: 0;
    overflow: hidden;
    color: var(--text-inverse);
    font-size: 0.96rem;
    font-weight: 850;
    line-height: 1.1;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .appearance-preview__select {
    flex: 0 0 auto;
    border: 1px solid color-mix(in srgb, var(--color-accent) 42%, transparent);
    border-radius: var(--radius-sm);
    background: color-mix(
      in srgb,
      var(--surface-accent-muted) 82%,
      transparent
    );
    padding: 0.32rem 0.48rem;
    color: var(--text-inverse);
    font-size: 0.62rem;
    font-weight: 800;
  }

  .appearance-preview__tabs {
    display: flex;
    gap: 0.72rem;
    overflow: hidden;
    border-bottom: 1px solid var(--border-default);
    color: var(--text-muted);
    font-size: 0.6rem;
    font-weight: 850;
    line-height: 1;
    white-space: nowrap;
  }

  .appearance-preview__tabs span {
    padding-bottom: 0.45rem;
  }

  .appearance-preview__tabs .is-active {
    border-bottom: 2px solid var(--color-accent);
    color: var(--color-accent-soft);
  }

  .appearance-preview__panel {
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--surface-panel) 82%, transparent);
    box-shadow: var(--shadow-panel);
  }

  .appearance-preview__panel-title {
    border-bottom: 1px solid var(--border-default);
    background:
      var(--gradient-section-header),
      color-mix(in srgb, var(--surface-panel-muted) 86%, transparent);
    padding: 0.55rem 0.65rem;
    color: var(--color-accent);
    font-size: 0.66rem;
    font-weight: 850;
  }

  .appearance-preview__stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(5.75rem, 1fr));
    gap: 0.5rem;
    padding: 0.65rem;
  }

  .appearance-preview__stats div {
    display: grid;
    gap: 0.32rem;
    min-height: 3rem;
    align-content: center;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background:
      var(--gradient-card),
      color-mix(in srgb, var(--surface-card) 64%, transparent);
    padding: 0.55rem;
  }

  .appearance-preview__stats span {
    color: var(--text-muted);
    font-size: 0.58rem;
    line-height: 1;
  }

  .appearance-preview__stats strong {
    color: var(--text-inverse);
    font-size: 1rem;
    line-height: 1;
  }
</style>
