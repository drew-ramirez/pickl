<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { CollectionTheme } from '$lib/types/collection-theme';
  import { treatmentForArtMode } from '$lib/types/collection-theme';

  const props = $props<{
    children?: Snippet;
    collectionTheme?: CollectionTheme | null;
  }>();

  const children = $derived(props.children);
  const collectionTheme = $derived(props.collectionTheme ?? null);
  const hasTheme = $derived(
    Boolean(collectionTheme?.heroImageUrl && collectionTheme?.ambientImageUrl),
  );
  const ambientTreatment = $derived(
    collectionTheme?.ambientTreatment ??
      (collectionTheme
        ? treatmentForArtMode(collectionTheme.artMode)
        : 'full-scene'),
  );
  const shellClass = $derived(
    [
      'collection-workspace',
      'collection-theme-shell',
      hasTheme ? 'has-theme' : '',
      ambientTreatment === 'side-ghosts' ? 'mode-centered' : 'mode-full-scene',
    ]
      .filter(Boolean)
      .join(' '),
  );
  const themeStyle = $derived(
    [
      `--collection-hero-image: ${collectionTheme?.heroImageUrl ? `url("${collectionTheme.heroImageUrl}")` : 'none'}`,
      `--collection-ambient-image: ${collectionTheme?.ambientImageUrl ? `url("${collectionTheme.ambientImageUrl}")` : 'none'}`,
      `--collection-hero-position: ${collectionTheme?.heroPosition ?? 'center 36%'}`,
      `--collection-ambient-position: ${collectionTheme?.ambientPosition ?? 'center'}`,
      `--collection-ambient-opacity: ${collectionTheme?.ambientOpacity ?? 0.38}`,
    ].join('; '),
  );
</script>

<div class={shellClass} style={themeStyle}>
  {#if hasTheme}
    {#if ambientTreatment === 'side-ghosts'}
      <div class="ambient-ghost ambient-ghost-left" aria-hidden="true"></div>
      <div class="ambient-ghost ambient-ghost-right" aria-hidden="true"></div>
    {:else}
      <div class="ambient-full-scene" aria-hidden="true"></div>
    {/if}
  {/if}

  <div class="collection-theme-content">
    {@render children?.()}
  </div>
</div>

<style>
  .collection-theme-shell {
    position: relative;
    min-height: calc(100vh - 65px);
    isolation: isolate;
    overflow-x: hidden;
    background: #05070d;
    color: var(--text-default);
  }

  .collection-theme-content {
    position: relative;
    z-index: 2;
    background: transparent;
  }

  .ambient-full-scene {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background-image:
      linear-gradient(
        90deg,
        rgba(5, 7, 13, 0.48) 0%,
        rgba(5, 7, 13, 0.32) 16%,
        rgba(5, 7, 13, 0.46) 34%,
        rgba(5, 7, 13, 0.5) 66%,
        rgba(5, 7, 13, 0.32) 84%,
        rgba(5, 7, 13, 0.48) 100%
      ),
      linear-gradient(180deg, rgba(5, 7, 13, 0.02), rgba(5, 7, 13, 0.58)),
      var(--collection-ambient-image);
    background-repeat: no-repeat;
    background-position: var(--collection-ambient-position, center);
    background-size: cover;
    filter: grayscale(85%) saturate(45%) contrast(110%) blur(1px);
    opacity: 0.74;
  }

  .ambient-ghost {
    position: fixed;
    top: 64px;
    bottom: 0;
    z-index: 0;
    width: min(46vw, 760px);
    pointer-events: none;
    background-image: var(--collection-ambient-image);
    background-repeat: no-repeat;
    background-position: center top;
    background-size: auto min(88vh, 820px);
    filter: grayscale(100%) saturate(35%) contrast(110%) blur(1px);
    opacity: 0.46;
  }

  .ambient-ghost-left {
    left: -72px;
    mask-image: linear-gradient(90deg, black 0%, black 64%, transparent 100%);
    -webkit-mask-image: linear-gradient(
      90deg,
      black 0%,
      black 64%,
      transparent 100%
    );
  }

  .ambient-ghost-right {
    right: -72px;
    transform: scaleX(-1);
    mask-image: linear-gradient(90deg, black 0%, black 64%, transparent 100%);
    -webkit-mask-image: linear-gradient(
      90deg,
      black 0%,
      black 64%,
      transparent 100%
    );
  }

  .collection-theme-shell.has-theme::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background:
      radial-gradient(
        circle at 50% 0%,
        rgba(139, 92, 246, 0.06),
        transparent 34%
      ),
      rgba(5, 7, 13, 0.06);
  }

  .collection-theme-shell :global(.collection-hero) {
    position: relative;
    z-index: 0;
    display: flex;
    min-height: clamp(360px, 34vw, 460px);
    align-items: end;
    isolation: isolate;
    overflow: visible;
  }

  .collection-theme-shell
    :global(.collection-hero.collection-hero--ambient-only) {
    min-height: auto;
    align-items: start;
  }

  .collection-theme-shell :global(.hero-art) {
    position: absolute;
    top: 0;
    left: 50%;
    width: 100vw;
    height: calc(100% + 180px);
    transform: translateX(-50%);
    pointer-events: none;
    background-image: var(--collection-hero-image);
    background-repeat: no-repeat;
  }

  .collection-theme-shell :global(.hero-art-backdrop) {
    z-index: -4;
    background-position: var(--collection-hero-position, center 36%);
    background-size: cover;
    filter: blur(16px) saturate(0.7) brightness(0.38);
    opacity: 0.12;
    transform: translateX(-50%) scale(1.08);
    mask-image: radial-gradient(
      ellipse 96% 80% at 50% 24%,
      rgba(0, 0, 0, 0.7) 0%,
      rgba(0, 0, 0, 0.38) 42%,
      rgba(0, 0, 0, 0.12) 64%,
      transparent 86%
    );
    -webkit-mask-image: radial-gradient(
      ellipse 96% 80% at 50% 24%,
      rgba(0, 0, 0, 0.7) 0%,
      rgba(0, 0, 0, 0.38) 42%,
      rgba(0, 0, 0, 0.12) 64%,
      transparent 86%
    );
  }

  .collection-theme-shell :global(.hero-art-focus) {
    z-index: -3;
    background-position: center 24%;
    background-size: max(1760px, 108vw) auto;
    filter: saturate(1.05) contrast(1.02);
    opacity: 0.96;
    mask-image: radial-gradient(
      ellipse 50% 62% at 50% 27%,
      black 0%,
      black 30%,
      rgba(0, 0, 0, 0.6) 44%,
      rgba(0, 0, 0, 0.22) 58%,
      transparent 74%
    );
    -webkit-mask-image: radial-gradient(
      ellipse 50% 62% at 50% 27%,
      black 0%,
      black 30%,
      rgba(0, 0, 0, 0.6) 44%,
      rgba(0, 0, 0, 0.22) 58%,
      transparent 74%
    );
  }

  .collection-theme-shell.mode-full-scene :global(.hero-art-focus) {
    background-position: center 26%;
    background-size: max(1760px, 108vw) auto;
  }

  .collection-theme-shell.mode-centered :global(.hero-art-focus) {
    background-position: center 25%;
    background-size: max(1440px, 92vw) auto;
  }

  .collection-theme-shell :global(.hero-edge-wash) {
    position: absolute;
    top: 0;
    left: 50%;
    z-index: -1;
    width: 100vw;
    height: calc(100% + 96px);
    transform: translateX(-50%);
    pointer-events: none;
    background:
      radial-gradient(
        ellipse 58% 50% at 50% 24%,
        rgba(5, 7, 13, 0) 0%,
        rgba(5, 7, 13, 0.04) 36%,
        rgba(5, 7, 13, 0.18) 64%,
        rgba(5, 7, 13, 0.32) 100%
      ),
      linear-gradient(
        90deg,
        rgba(5, 7, 13, 0.48) 0%,
        rgba(5, 7, 13, 0.24) 10%,
        rgba(5, 7, 13, 0.08) 34%,
        rgba(5, 7, 13, 0.08) 66%,
        rgba(5, 7, 13, 0.24) 90%,
        rgba(5, 7, 13, 0.48) 100%
      ),
      linear-gradient(
        180deg,
        rgba(5, 7, 13, 0.02) 0%,
        rgba(5, 7, 13, 0.06) 28%,
        rgba(5, 7, 13, 0.18) 78%,
        rgba(5, 7, 13, 0.24) 100%
      );
    mask-image: linear-gradient(
      180deg,
      black 0%,
      rgba(0, 0, 0, 0.78) 58%,
      transparent 100%
    );
    -webkit-mask-image: linear-gradient(
      180deg,
      black 0%,
      rgba(0, 0, 0, 0.78) 58%,
      transparent 100%
    );
  }

  .collection-theme-shell :global(.hero-fade) {
    position: absolute;
    bottom: -96px;
    left: 50%;
    z-index: -2;
    width: 100vw;
    height: 200px;
    transform: translateX(-50%);
    pointer-events: none;
    background:
      radial-gradient(
        ellipse 70% 55% at 50% 0%,
        rgba(5, 7, 13, 0) 0%,
        rgba(5, 7, 13, 0.18) 38%,
        rgba(5, 7, 13, 0.34) 68%,
        rgba(5, 7, 13, 0.42) 100%
      ),
      linear-gradient(
        180deg,
        rgba(5, 7, 13, 0) 0%,
        rgba(5, 7, 13, 0.2) 54%,
        rgba(5, 7, 13, 0.34) 100%
      );
    mask-image: linear-gradient(
      180deg,
      black 0%,
      rgba(0, 0, 0, 0.7) 48%,
      transparent 100%
    );
    -webkit-mask-image: linear-gradient(
      180deg,
      black 0%,
      rgba(0, 0, 0, 0.7) 48%,
      transparent 100%
    );
  }

  .collection-theme-shell :global(.collection-hero__inner) {
    position: relative;
    z-index: 4;
    padding-top: clamp(5.5rem, 8vw, 8rem);
    padding-bottom: 7rem;
  }

  .collection-theme-shell
    :global(
      .collection-hero.collection-hero--ambient-only .collection-hero__inner
    ) {
    padding-top: clamp(1.75rem, 2.5vw, 2.5rem);
    padding-bottom: 0.5rem;
  }

  .collection-theme-shell :global(.collection-body__inner) {
    position: relative;
    z-index: 6;
    background: transparent;
    padding-top: 1.5rem;
  }

  .collection-theme-shell.has-theme :global(.collection-body__inner) {
    margin-top: -104px;
    padding-top: 0;
  }

  .collection-theme-shell.has-theme
    :global(
      .collection-hero.collection-hero--ambient-only + .collection-body__inner
    ) {
    margin-top: 0;
    padding-top: 0.5rem;
  }

  @media (max-width: 900px) {
    .ambient-ghost {
      opacity: 0.28;
      width: 64vw;
      background-size: auto 620px;
    }

    .ambient-ghost-left {
      left: -260px;
    }

    .ambient-ghost-right {
      right: -260px;
    }
  }

  @media (max-width: 767px) {
    .collection-theme-shell :global(.collection-hero) {
      min-height: 300px;
    }

    .collection-theme-shell
      :global(.collection-hero.collection-hero--ambient-only) {
      min-height: auto;
    }

    .ambient-ghost {
      opacity: 0.16;
    }

    .collection-theme-shell :global(.collection-hero__inner) {
      padding-top: 4.75rem;
      padding-bottom: 5rem;
    }

    .collection-theme-shell
      :global(
        .collection-hero.collection-hero--ambient-only .collection-hero__inner
      ) {
      padding-top: 1.25rem;
      padding-bottom: 0.5rem;
    }

    .collection-theme-shell.has-theme :global(.collection-body__inner) {
      margin-top: -48px;
    }

    .collection-theme-shell.has-theme
      :global(
        .collection-hero.collection-hero--ambient-only + .collection-body__inner
      ) {
      margin-top: 0;
      padding-top: 0.5rem;
    }
  }
</style>
