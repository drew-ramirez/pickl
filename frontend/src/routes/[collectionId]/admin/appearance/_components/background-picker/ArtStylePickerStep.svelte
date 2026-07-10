<script lang="ts">
  import type {
    CollectionArtMode,
    CollectionTheme,
  } from '$lib/types/collection-theme';
  import type { ChampionOption, SkinOption } from './types';

  const p = $props<{
    champion: ChampionOption;
    skin: SkinOption;
    artMode: CollectionArtMode;
    previewTheme: CollectionTheme | null;
    onBack: () => void;
    onModeChange: (mode: CollectionArtMode) => void;
  }>();

  const artModeLabel = $derived(
    p.artMode === 'centered' ? 'Centered on Champion' : 'Full Scene Art',
  );
  const cssImage = (url: string | null | undefined) =>
    url ? `url("${url}")` : 'none';
</script>

<div class="grid gap-4 lg:grid-cols-[17rem_1fr]">
  <div class="space-y-3">
    <button type="button" class="ui-button ui-button--ghost" onclick={p.onBack}>
      Back to skins
    </button>
    {#each [{ mode: 'centered' as const, title: 'Centered on Champion', detail: 'Best when you want the selected champion to be the focus.' }, { mode: 'full-scene' as const, title: 'Full Scene Art', detail: 'Wider scene art that usually works better behind dashboards.' }] as option}
      <button
        type="button"
        class:active={p.artMode === option.mode}
        class="art-option"
        onclick={() => p.onModeChange(option.mode)}
      >
        <strong>{option.title}</strong>
        <span>{option.detail}</span>
      </button>
    {/each}
  </div>

  {#if p.previewTheme}
    <div
      class:theme-preview--centered={p.previewTheme.ambientTreatment ===
        'side-ghosts'}
      class="theme-preview"
      style={`--preview-hero: ${cssImage(p.previewTheme.heroImageUrl)}; --preview-ambient: ${cssImage(p.previewTheme.ambientImageUrl)}; --preview-hero-position: ${p.previewTheme.heroPosition};`}
    >
      <div class="theme-preview__ambient"></div>
      <div class="theme-preview__wash"></div>
      <div class="theme-preview__meta">
        {#if p.skin.tileUrl}
          <img src={p.skin.tileUrl} alt="" width="40" height="40" />
        {/if}
        <div>
          <p>{p.champion.name} - {p.skin.name}</p>
          <span>{artModeLabel}</span>
        </div>
      </div>
      <div class="theme-preview__hero">
        <div class="theme-preview__hero-art"></div>
        <div class="theme-preview__hero-wash"></div>
        <div class="theme-preview__hero-copy">
          <p>{p.champion.name} Dashboard</p>
          <span>{artModeLabel}</span>
        </div>
      </div>
      <div class="theme-preview__panel"></div>
    </div>
  {/if}
</div>

<style>
  .art-option {
    width: 100%;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: var(--surface-panel-muted);
    padding: 0.75rem;
    text-align: left;
  }

  .art-option.active {
    border-color: var(--color-accent);
    background: var(--surface-accent-muted);
  }

  .art-option strong,
  .art-option span {
    display: block;
  }

  .art-option strong {
    color: var(--text-default);
  }

  .art-option span {
    margin-top: 0.25rem;
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  .theme-preview {
    position: relative;
    min-height: 20rem;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background: #05070d;
  }

  .theme-preview__ambient,
  .theme-preview__wash {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .theme-preview__ambient {
    background:
      linear-gradient(180deg, rgba(5, 7, 13, 0.12), rgba(5, 7, 13, 0.68)),
      var(--preview-ambient);
    background-position: center;
    background-size: cover;
    filter: grayscale(85%) saturate(45%) contrast(110%) blur(1px);
    opacity: 0.72;
  }

  .theme-preview--centered .theme-preview__ambient {
    background-size: auto 120%;
    opacity: 0.48;
  }

  .theme-preview__wash {
    z-index: 1;
    background: radial-gradient(
      ellipse at 50% 4%,
      color-mix(in srgb, var(--color-accent) 9%, transparent),
      transparent 44%
    );
  }

  .theme-preview__meta,
  .theme-preview__hero,
  .theme-preview__panel {
    position: relative;
    z-index: 2;
    margin: 1rem;
  }

  .theme-preview__meta {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .theme-preview__meta img {
    width: 2.5rem;
    height: 2.5rem;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    object-fit: cover;
  }

  .theme-preview__meta p,
  .theme-preview__hero p {
    color: var(--text-inverse);
    font-weight: 800;
  }

  .theme-preview__meta span,
  .theme-preview__hero span {
    color: var(--text-muted);
    font-size: 0.75rem;
  }

  .theme-preview__hero,
  .theme-preview__panel {
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
  }

  .theme-preview__hero {
    display: flex;
    min-height: 9.5rem;
    align-items: end;
    padding: 1rem;
    background: #05070d;
  }

  .theme-preview__hero-art,
  .theme-preview__hero-wash {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .theme-preview__hero-art {
    background-image: var(--preview-hero);
    background-repeat: no-repeat;
    background-position: var(--preview-hero-position, center 36%);
    background-size: cover;
  }

  .theme-preview__hero-wash {
    background: linear-gradient(
      180deg,
      rgba(5, 7, 13, 0.04),
      rgba(5, 7, 13, 0.2) 52%,
      rgba(5, 7, 13, 0.78)
    );
  }

  .theme-preview__hero-copy {
    position: relative;
    z-index: 1;
  }

  .theme-preview__panel {
    height: 6.5rem;
    background: color-mix(in srgb, var(--surface-panel) 78%, transparent);
    backdrop-filter: blur(12px);
  }
</style>
