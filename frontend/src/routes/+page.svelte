<script lang="ts">
  import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
  import type { CollectionTheme } from '$lib/types/collection-theme';
  import type { PageData } from './$types';

  type LandingCollection = {
    collectionId: string;
    name: string;
    collectionTheme?: CollectionTheme | null;
  };

  type CollectionSlot =
    | {
        kind: 'collection';
        collection: LandingCollection;
        imageStyle: string | null;
        hasImage: boolean;
      }
    | {
        kind: 'empty';
        key: string;
      }
    | {
        kind: 'create';
        key: string;
      };

  type FeatureTone = 'info' | 'success' | 'warning';

  let { data }: { data: PageData } = $props();

  const MAX_REAL_COLLECTIONS = 2;
  const collections = $derived((data.collections ?? []) as LandingCollection[]);
  const visibleCollections = $derived(
    collections.slice(0, MAX_REAL_COLLECTIONS),
  );
  const collectionSlots = $derived.by((): CollectionSlot[] => {
    const slots = visibleCollections.map((collection): CollectionSlot => {
      const imageStyle = getThemeImageStyle(collection.collectionTheme);
      return {
        kind: 'collection',
        collection,
        imageStyle,
        hasImage: Boolean(imageStyle),
      };
    });

    for (let index = slots.length; index < MAX_REAL_COLLECTIONS; index += 1) {
      slots.push({ kind: 'empty', key: `empty-${index}` });
    }

    slots.push({ kind: 'create', key: 'create-collection' });
    return slots;
  });

  const features: Array<{
    title: string;
    description: string;
    tone: FeatureTone;
  }> = [
    {
      title: "Tournament Pick'Ems",
      description: "Pick'Em templates that score themselves off match results.",
      tone: 'info',
    },
    {
      title: 'Control Every Stage',
      description:
        'Draftboards, bracket simulators, and match logistics in one collection workspace.',
      tone: 'success',
    },
    {
      title: 'Showcase Your Community',
      description:
        'Share collections populated with stats from your community inhouses and tournaments.',
      tone: 'warning',
    },
  ];

  function escapeCssUrl(value: string): string {
    return value.replace(/["\\]/g, '\\$&');
  }

  function getThemeImageStyle(
    theme: CollectionTheme | null | undefined,
  ): string | null {
    const imageUrl = theme?.heroImageUrl ?? theme?.ambientImageUrl ?? null;
    if (!imageUrl) return null;

    const position = theme?.heroImageUrl
      ? (theme.heroPosition ?? 'center 36%')
      : (theme?.ambientPosition ?? 'center');
    return `--collection-card-image: url("${escapeCssUrl(imageUrl)}"); --collection-card-position: ${position};`;
  }

  function slotKey(slot: CollectionSlot): string {
    if (slot.kind === 'collection')
      return `collection-${slot.collection.collectionId}`;
    return slot.key;
  }
</script>

<CollectionWorkspaceShell contentClass="space-y-0">
  <div class="landing-command-center">
    <section class="landing-hero-grid" aria-labelledby="landing-title">
      <div class="identity-column">
        <h1
          id="landing-title"
          class="identity-title"
          aria-label="Predictions Insights Collection Kit for League of Legends"
        >
          <span><strong>P</strong>redictions</span>
          <span><strong>I</strong>nsights</span>
          <span><strong>C</strong>ollection</span>
          <span><strong>K</strong>it <em>for</em></span>
          <span class="title-league-line"
            ><strong>L</strong>eague <em>of Legends</em></span
          >
        </h1>
        <p class="identity-copy">
          Cultivate your community through inhouses, season-long leagues,
          tournament Pick'Ems, curated brackets, and draft tools.
        </p>
      </div>

      <div class="hero-card-column">
        <section
          id="collections"
          class="collection-row"
          aria-labelledby="collections-title"
        >
          <div class="row-heading">
            <div>
              <p class="section-kicker">Public Collections</p>
              <h2 id="collections-title">Open a collection's dashboard</h2>
            </div>
          </div>

          <div class="collection-grid">
            {#each collectionSlots as slot (slotKey(slot))}
              {#if slot.kind === 'collection'}
                <a
                  class={`collection-card collection-card--collection ${
                    slot.hasImage ? 'collection-card--image' : ''
                  }`}
                  href={`/${slot.collection.collectionId}/dashboard`}
                  style={slot.imageStyle ?? undefined}
                  aria-label={`Open dashboard for ${slot.collection.name}`}
                >
                  <span class="collection-card__badge"
                    >{slot.collection.collectionId}</span
                  >
                  <span class="collection-card__body">
                    <h3>{slot.collection.name}</h3>
                    <span class="collection-card__action">Open dashboard</span>
                  </span>
                </a>
              {:else if slot.kind === 'empty'}
                <article class="collection-card collection-card--empty">
                  <span class="collection-card__badge">Slot open</span>
                  <span class="collection-card__body">
                    <h3>No collection published</h3>
                    <p>Published community workspaces will appear here.</p>
                  </span>
                </article>
              {:else}
                <article class="collection-card collection-card--create">
                  <span class="collection-card__badge">Create</span>
                  <span class="collection-card__body">
                    <h3>Start a new collection</h3>
                    <button class="placeholder-action" type="button" disabled
                      >Coming soon</button
                    >
                  </span>
                </article>
              {/if}
            {/each}
          </div>
        </section>

        <section class="feature-row" aria-label="PickL features">
          <div class="feature-grid">
            {#each features as feature}
              <article class={`feature-card feature-card--${feature.tone}`}>
                <span class="feature-card__accent" aria-hidden="true"></span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            {/each}
          </div>
        </section>
      </div>
    </section>

    <section class="action-preview" aria-labelledby="action-preview-title">
      <div class="action-preview__copy">
        <p class="section-kicker">Product Preview</p>
        <h2 id="action-preview-title">See PickL in action</h2>
        <p>
          Dashboard showcase placeholder while the final sample workspace is
          prepared.
        </p>
      </div>
      <div class="preview-board" aria-hidden="true">
        <div class="preview-main">
          <span class="preview-bar preview-bar--wide"></span>
          <span class="preview-bar"></span>
          <span class="preview-track">
            <span></span>
          </span>
          <span class="preview-track preview-track--info">
            <span></span>
          </span>
          <span class="preview-track preview-track--success">
            <span></span>
          </span>
        </div>
        <div class="preview-side">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </section>
  </div>
</CollectionWorkspaceShell>

<style>
  h1,
  h2,
  h3,
  p {
    margin: 0;
  }

  .landing-command-center {
    position: relative;
    isolation: isolate;
    min-width: 0;
    overflow: visible;
    --landing-ambient-image: url('/assets/riot/cdragon/assets/characters/amumu/skins/skin53/images/amumu_splash_uncentered_53.jpg');
  }

  .landing-command-center::before {
    position: absolute;
    top: -2rem;
    bottom: -4rem;
    left: 50%;
    width: 100vw;
    z-index: -2;
    background-image: var(--landing-ambient-image);
    background-position: 5% 66%;
    background-size: max(2100px, 118vw) auto;
    content: '';
    filter: grayscale(90%) saturate(100%) contrast(102%) brightness(0.94);
    transform: translateX(-50%) scaleX(-1);
  }

  .landing-command-center::after {
    position: absolute;
    top: -2rem;
    bottom: -4rem;
    left: 50%;
    width: 100vw;
    z-index: -1;
    background-image:
      linear-gradient(
        118deg,
        transparent 0%,
        transparent 42%,
        rgba(0, 0, 0, 0.46) 78%,
        rgba(0, 0, 0, 0.82) 100%
      ),
      linear-gradient(
        180deg,
        rgba(0, 0, 0, 0) 42%,
        rgba(0, 0, 0, 0.4) 76%,
        rgba(0, 0, 0, 0.9) 100%
      ),
      linear-gradient(
        90deg,
        rgba(5, 7, 13, 0.76) 0%,
        rgba(5, 7, 13, 0.5) 18%,
        rgba(5, 7, 13, 0.68) 48%,
        rgba(5, 7, 13, 0.84) 100%
      ),
      linear-gradient(180deg, rgba(5, 7, 13, 0.38), rgba(0, 0, 0, 0.98) 76%),
      linear-gradient(rgba(205, 211, 248, 0.032) 1px, transparent 1px),
      linear-gradient(90deg, rgba(205, 211, 248, 0.02) 1px, transparent 1px);
    background-position: center, center, center, center, center, center;
    background-size:
      cover,
      cover,
      cover,
      cover,
      44px 44px,
      44px 44px;
    backdrop-filter: blur(0.75px);
    content: '';
    transform: translateX(-50%);
    opacity: 1;
  }

  .landing-hero-grid {
    position: relative;
    z-index: 1;
    display: grid;
    min-width: 0;
    gap: 1.25rem;
  }

  .identity-column {
    display: flex;
    min-width: 0;
    min-height: 22rem;
    flex-direction: column;
    justify-content: center;
    padding: 1rem 0 1.25rem;
  }

  .identity-title {
    display: grid;
    max-width: 48rem;
    color: var(--text-inverse);
    font-size: 3.05rem;
    font-weight: 950;
    line-height: 0.9;
    letter-spacing: 0;
  }

  .identity-title span {
    min-width: 0;
    overflow-wrap: normal;
  }

  .identity-title strong {
    color: var(--color-accent);
    font-weight: 950;
    text-shadow: 0 0 22px rgba(156, 106, 255, 0.34);
  }

  .identity-title em {
    color: #a4abc2;
    font-size: 0.48em;
    font-style: normal;
    font-weight: 850;
  }

  .title-league-line {
    white-space: nowrap;
  }

  .identity-copy {
    margin-top: 0.95rem;
    max-width: 31rem;
    color: var(--text-muted);
    font-size: 1rem;
    line-height: 1.55;
  }

  .hero-card-column {
    display: grid;
    min-width: 0;
    align-content: center;
    gap: 1rem;
  }

  .collection-row,
  .feature-row {
    min-width: 0;
  }

  .row-heading {
    display: flex;
    min-width: 0;
    align-items: end;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 0.75rem;
  }

  .section-kicker {
    color: var(--color-accent-soft);
    font-size: 0.72rem;
    font-weight: 850;
    line-height: 1;
    letter-spacing: 0;
    text-transform: uppercase;
  }

  .row-heading h2,
  .action-preview h2 {
    margin-top: 0.3rem;
    color: var(--text-inverse);
    font-size: 1.05rem;
    font-weight: 850;
    line-height: 1.2;
    letter-spacing: 0;
  }

  .collection-grid,
  .feature-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
    min-width: 0;
  }

  .collection-card,
  .feature-card {
    position: relative;
    min-width: 0;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-panel);
  }

  .collection-card {
    display: flex;
    min-height: 14.25rem;
    flex-direction: column;
    justify-content: space-between;
    padding: 1rem;
    background:
      linear-gradient(
        145deg,
        rgba(156, 106, 255, 0.17),
        rgba(19, 165, 255, 0.08) 44%,
        rgba(8, 8, 12, 0.96) 100%
      ),
      color-mix(in srgb, var(--surface-panel-strong) 72%, transparent);
    color: var(--text-default);
    transition:
      transform 150ms ease,
      border-color 150ms ease,
      box-shadow 150ms ease;
  }

  .collection-card--collection {
    text-decoration: none;
  }

  .collection-card--collection::before {
    position: absolute;
    inset: 0;
    z-index: 0;
    background:
      linear-gradient(180deg, rgba(0, 0, 0, 0.24), rgba(0, 0, 0, 0.82)),
      linear-gradient(
        135deg,
        rgba(156, 106, 255, 0.24),
        rgba(19, 165, 255, 0.08)
      );
    content: '';
  }

  .collection-card--image::before {
    background-image:
      linear-gradient(180deg, rgba(0, 0, 0, 0.14), rgba(0, 0, 0, 0.82)),
      linear-gradient(90deg, rgba(5, 7, 13, 0.28), rgba(5, 7, 13, 0.68)),
      var(--collection-card-image);
    background-position:
      center, center, var(--collection-card-position, center);
    background-size: cover;
    filter: saturate(1.04) contrast(1.04);
  }

  .collection-card::after,
  .feature-card::after {
    position: absolute;
    inset: 0;
    z-index: 0;
    background:
      linear-gradient(
          90deg,
          var(--card-accent, var(--color-accent)),
          transparent 64%
        )
        top / 100% 2px no-repeat,
      linear-gradient(180deg, rgba(255, 255, 255, 0.055), transparent 34%);
    content: '';
    pointer-events: none;
  }

  .collection-card > *,
  .feature-card > * {
    position: relative;
    z-index: 1;
  }

  .collection-card--collection:hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--color-accent) 64%, transparent);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }

  .collection-card__badge {
    display: inline-flex;
    max-width: 100%;
    align-self: flex-start;
    overflow: hidden;
    border: 1px solid rgba(205, 211, 248, 0.24);
    border-radius: var(--radius-md);
    background: rgba(0, 0, 0, 0.36);
    padding: 0.36rem 0.48rem;
    color: var(--color-accent-soft);
    font-family:
      ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono',
      'Courier New', monospace;
    font-size: 0.68rem;
    font-weight: 850;
    line-height: 1;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .collection-card__body {
    display: grid;
    gap: 0.65rem;
    margin-top: auto;
    padding-top: 2rem;
  }

  .collection-card h3,
  .feature-card h3 {
    color: var(--text-inverse);
    font-weight: 850;
    line-height: 1.15;
    letter-spacing: 0;
    overflow-wrap: anywhere;
  }

  .collection-card h3 {
    font-size: 1.12rem;
  }

  .collection-card p,
  .feature-card p,
  .action-preview p {
    color: var(--text-muted);
    font-size: 0.86rem;
    line-height: 1.45;
  }

  .collection-card__action {
    display: inline-flex;
    width: fit-content;
    align-items: center;
    gap: 0.42rem;
    color: var(--text-inverse);
    font-size: 0.78rem;
    font-weight: 850;
    line-height: 1;
  }

  .collection-card__action::after {
    display: block;
    width: 0.42rem;
    height: 0.42rem;
    border-top: 2px solid currentColor;
    border-right: 2px solid currentColor;
    content: '';
    transform: rotate(45deg);
  }

  .collection-card--empty {
    border-style: dashed;
    background:
      linear-gradient(
        145deg,
        rgba(205, 211, 248, 0.07),
        rgba(20, 20, 20, 0.62)
      ),
      rgba(0, 0, 0, 0.42);
  }

  .collection-card--create {
    --card-accent: var(--color-info);
    background:
      linear-gradient(
        145deg,
        rgba(19, 165, 255, 0.18),
        rgba(156, 106, 255, 0.1) 44%
      ),
      rgba(7, 9, 14, 0.86);
  }

  .placeholder-action {
    display: inline-flex;
    width: fit-content;
    min-height: 2rem;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: rgba(0, 0, 0, 0.34);
    padding: 0.48rem 0.62rem;
    color: var(--text-muted);
    font-size: 0.78rem;
    font-weight: 850;
    line-height: 1;
    cursor: not-allowed;
  }

  .feature-card {
    display: flex;
    min-height: 10.6rem;
    flex-direction: column;
    padding: 1rem;
    background:
      linear-gradient(
        180deg,
        rgba(255, 255, 255, 0.045),
        rgba(20, 20, 20, 0.08)
      ),
      rgba(9, 9, 12, 0.72);
    backdrop-filter: blur(10px);
  }

  .feature-card--info {
    --card-accent: var(--color-info);
  }

  .feature-card--success {
    --card-accent: var(--color-success);
  }

  .feature-card--warning {
    --card-accent: var(--color-warning);
  }

  .feature-card__accent {
    display: flex;
    height: 1.25rem;
    align-items: center;
    gap: 0.45rem;
    margin-bottom: 3.25rem;
  }

  .feature-card__accent::before {
    display: block;
    width: 2.35rem;
    height: 2px;
    border-radius: 999px;
    background: var(--card-accent, var(--color-accent));
    box-shadow: 0 0 14px
      color-mix(
        in srgb,
        var(--card-accent, var(--color-accent)) 32%,
        transparent
      );
    content: '';
  }

  .feature-card__accent::after {
    display: block;
    width: 0.38rem;
    height: 0.38rem;
    border-radius: 999px;
    background: var(--card-accent, var(--color-accent));
    content: '';
    opacity: 0.88;
  }

  .feature-card h3 {
    margin-top: 0;
    font-size: 1rem;
  }

  .feature-card p {
    margin-top: 0.42rem;
  }

  .action-preview {
    position: relative;
    z-index: 1;
    display: grid;
    gap: 1rem;
    margin-top: 1.1rem;
    border-top: 1px solid var(--border-default);
    padding-top: 1.1rem;
  }

  .action-preview__copy {
    max-width: 28rem;
  }

  .action-preview__copy p:not(.section-kicker) {
    margin-top: 0.45rem;
  }

  .preview-board {
    display: grid;
    min-height: 15rem;
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background:
      linear-gradient(135deg, rgba(156, 106, 255, 0.08), transparent 46%),
      rgba(0, 0, 0, 0.48);
    padding: 1rem;
    box-shadow: var(--shadow-panel);
  }

  .preview-main,
  .preview-side {
    min-width: 0;
    border: 1px solid rgba(205, 211, 248, 0.11);
    border-radius: var(--radius-md);
    background: rgba(5, 5, 7, 0.58);
  }

  .preview-main {
    display: grid;
    align-content: start;
    gap: 0.95rem;
    padding: 1rem;
  }

  .preview-bar {
    display: block;
    width: 48%;
    height: 0.7rem;
    border-radius: 999px;
    background: rgba(205, 211, 248, 0.22);
  }

  .preview-bar--wide {
    width: 72%;
    background: rgba(255, 255, 255, 0.42);
  }

  .preview-track {
    display: block;
    overflow: hidden;
    height: 0.82rem;
    border-radius: 999px;
    background: rgba(205, 211, 248, 0.1);
  }

  .preview-track span {
    display: block;
    width: 64%;
    height: 100%;
    border-radius: inherit;
    background: var(--color-accent);
  }

  .preview-track--info span {
    width: 46%;
    background: var(--color-info);
  }

  .preview-track--success span {
    width: 78%;
    background: var(--color-success);
  }

  .preview-side {
    display: grid;
    gap: 0.8rem;
    padding: 0.85rem;
  }

  .preview-side span {
    display: block;
    min-height: 3.25rem;
    border-radius: var(--radius-sm);
    background:
      linear-gradient(90deg, rgba(205, 211, 248, 0.14), transparent 62%),
      rgba(205, 211, 248, 0.055);
  }

  @media (min-width: 640px) {
    .identity-title {
      font-size: 4.25rem;
    }

    .collection-grid,
    .feature-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .preview-board {
      grid-template-columns: minmax(0, 1.35fr) minmax(10rem, 0.65fr);
    }
  }

  @media (min-width: 860px) {
    .identity-column {
      min-height: 25rem;
    }

    .identity-title {
      font-size: 5.35rem;
    }
  }

  @media (min-width: 1100px) {
    .landing-hero-grid {
      grid-template-columns: minmax(24rem, 0.78fr) minmax(0, 1.22fr);
      align-items: stretch;
      min-height: min(34.5rem, calc(100svh - 10rem));
    }

    .identity-column {
      min-height: 0;
      padding: 0.25rem 0 0;
    }

    .identity-title {
      font-size: 4.05rem;
      line-height: 0.91;
    }

    .collection-grid,
    .feature-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .collection-card {
      min-height: 15rem;
    }

    .feature-card {
      min-height: 11.1rem;
    }

    .action-preview {
      grid-template-columns: minmax(18rem, 0.6fr) minmax(0, 1.4fr);
      align-items: center;
    }
  }

  @media (min-width: 1280px) {
    .identity-title {
      font-size: 4.75rem;
      line-height: 0.9;
    }
  }

  @media (max-width: 520px) {
    .identity-column {
      min-height: 21rem;
      padding-top: 0.25rem;
    }

    .identity-title {
      font-size: 2.82rem;
      line-height: 0.92;
    }

    .row-heading {
      align-items: flex-start;
      flex-direction: column;
      gap: 0.5rem;
    }

    .collection-card {
      min-height: 12.5rem;
    }

    .feature-card {
      min-height: 9.4rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .collection-card {
      transition: none;
    }

    .collection-card--collection:hover {
      transform: none;
    }
  }
</style>
