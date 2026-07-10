<script lang="ts">
  import type { Snippet } from 'svelte';
  import CollectionThemeBackground from './CollectionThemeBackground.svelte';
  import type { CollectionTheme } from '$lib/types/collection-theme';

  const props = $props<{
    children?: Snippet;
    header?: Snippet;
    contentClass?: string;
    fullBleed?: boolean;
    collectionTheme?: CollectionTheme | null;
  }>();

  const children = $derived(props.children);
  const header = $derived(props.header);
  const contentClass = $derived(props.contentClass ?? 'space-y-8');
  const fullBleed = $derived(props.fullBleed ?? false);
  const collectionTheme = $derived(props.collectionTheme ?? null);
  const hasTheme = $derived(Boolean(collectionTheme?.heroImageUrl));
  // Temporary overhaul switch: keep grayscale ambient theme active, but disable colored hero art.
  const showColoredHero = false;
  const useCompactHero = $derived(!hasTheme || !showColoredHero);
  const heroClass = $derived(
    `collection-hero ${useCompactHero ? 'collection-hero--ambient-only' : ''}`,
  );
</script>

<CollectionThemeBackground {collectionTheme}>
  {#if header}
    <section class={heroClass}>
      {#if hasTheme && showColoredHero}
        <div class="hero-art hero-art-backdrop" aria-hidden="true"></div>
        <div class="hero-art hero-art-focus" aria-hidden="true"></div>
        <div class="hero-edge-wash" aria-hidden="true"></div>
        <div class="hero-fade" aria-hidden="true"></div>
      {/if}
      <div
        class={fullBleed
          ? 'w-full px-0 py-0'
          : 'collection-workspace__inner collection-hero__inner'}
      >
        {@render header()}
      </div>
    </section>
  {/if}

  <section
    class={fullBleed
      ? 'w-full px-0 py-0'
      : 'collection-workspace__inner collection-body__inner'}
  >
    <div class={contentClass}>
      {@render children?.()}
    </div>
  </section>
</CollectionThemeBackground>
