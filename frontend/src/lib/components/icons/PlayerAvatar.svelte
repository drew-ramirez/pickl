<script lang="ts">
  import { useCollectionAssets } from '$lib/stores/collections';
  import { resolvePlayerAvatar } from '$lib/utils/asset-resolver';

  interface Props {
    player?: string | null;
    class?: string;
    imageClass?: string;
    placeholderClass?: string;
    alt?: string;
    lazy?: boolean;
    priority?: boolean;
    fetchPriority?: 'high' | 'low' | 'auto';
    width?: number;
    height?: number;
    framed?: boolean;
  }

  const assets = useCollectionAssets();

  let {
    player = null,
    class: className = '',
    imageClass = '',
    placeholderClass = '',
    alt = '',
    lazy = true,
    priority = false,
    fetchPriority = 'auto',
    width = 40,
    height = 40,
    framed = true,
  }: Props = $props();

  let resolvedSrc = $state<string | null>(null);

  $effect(() => {
    resolvedSrc = resolvePlayerAvatar(assets, player);
  });

  let computedAlt = $state('');

  $effect(() => {
    computedAlt =
      alt && alt.trim().length
        ? alt
        : player && typeof player === 'string' && player.trim().length
          ? `${player} avatar`
          : 'Player avatar';
  });

  const initials = () => {
    if (!player || typeof player !== 'string' || !player.trim().length) {
      return '?';
    }

    const segments = player.trim().split(/\s+/);
    if (segments.length === 1) {
      return segments[0].slice(0, 2).toUpperCase();
    }

    return segments
      .slice(0, 2)
      .map((segment) => segment.charAt(0).toUpperCase())
      .join('');
  };

  const loadingMode = $derived(priority ? 'eager' : lazy ? 'lazy' : 'eager');
  const resolvedFetchPriority = $derived(priority ? 'high' : fetchPriority);
</script>

<div
  class={`relative aspect-square overflow-hidden rounded-full ${framed ? 'border border-slate-800 bg-slate-950/60' : ''} ${className}`}
>
  {#if resolvedSrc}
    <img
      src={resolvedSrc}
      alt={computedAlt}
      {width}
      {height}
      class={`h-full w-full object-cover ${imageClass}`}
      loading={loadingMode}
      decoding="async"
      fetchpriority={resolvedFetchPriority}
      onerror={() => {
        resolvedSrc = null;
      }}
    />
  {:else}
    <div
      class={`flex h-full w-full items-center justify-center bg-zinc-900 text-xs font-semibold tracking-wide text-slate-400 uppercase ${placeholderClass}`}
    >
      {initials()}
    </div>
  {/if}
</div>
