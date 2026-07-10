<script lang="ts">
  import type { Match } from '$lib/types/bracket';
  import {
    computeEdges,
    hoveredMatchId,
    matchRects,
  } from '$lib/stores/connectors';
  import { onDestroy, onMount } from 'svelte';

  export let matches: Match[] = [];

  let rootEl: HTMLDivElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let frame = 0;
  // SSR guard: Svelte runs this component during server rendering, but window isn't available there.
  const isBrowser = typeof window !== 'undefined';

  interface PathRender {
    key: string;
    d: string;
    hovered: boolean;
    dashed: boolean;
    isLoser: boolean;
  }

  let svgLeft = 0;
  let svgTop = 0;
  let svgWidth = 0;
  let svgHeight = 0;
  let paths: PathRender[] = [];

  // When rendering on the server there is no RAF; skip scheduling until we're in the browser.
  const scheduleUpdate = () => {
    if (!isBrowser) return;
    if (frame) return;
    frame = window.requestAnimationFrame(() => {
      frame = 0;
      updateContainerRect();
      computePaths();
    });
  };

  // Avoid touching layout metrics until after hydration (SSR doesn't have DOM APIs).
  function updateContainerRect() {
    if (!isBrowser || !rootEl) return;
    const rect = rootEl.getBoundingClientRect();
    svgLeft = rect.left;
    svgTop = rect.top;
    svgWidth = rect.width;
    svgHeight = rect.height;
  }

  function computePaths() {
    if (!svgWidth || !svgHeight) {
      paths = [];
      return;
    }
    const edges = computeEdges(matches);
    const rectMap = $matchRects;
    const hovered = $hoveredMatchId;

    const next: PathRender[] = [];

    for (const edge of edges) {
      const fromRect = rectMap.get(edge.from);
      const toRect = rectMap.get(edge.to);
      if (!fromRect || !toRect) continue;
      if (
        edge.type === 'loser' &&
        (edge.fromLane === 'upper' || edge.fromLane === undefined) &&
        edge.toLane === 'lower'
      ) {
        continue;
      }

      const startX = fromRect.right - svgLeft;
      const startY = fromRect.top + fromRect.height / 2 - svgTop;
      const endX = toRect.left - svgLeft;
      const endY = toRect.top + toRect.height / 2 - svgTop;

      const deltaX = endX - startX;
      if (deltaX <= 4) continue;

      const minFinalLeg = 48;
      const isLoser = edge.type === 'loser';

      const segments: string[] = [`M ${startX} ${startY}`];

      if (isLoser) {
        const dropPad = Math.max(36, Math.min(deltaX * 0.25, 120));
        let dropX = startX + dropPad;
        let finalX =
          endX -
          Math.max(
            minFinalLeg,
            Math.min(deltaX * 0.25 + (edge.toLane === 'finals' ? 40 : 0), 160),
          );

        finalX = Math.min(finalX, endX - 12);
        if (finalX <= dropX + minFinalLeg) {
          finalX = dropX + minFinalLeg;
        }
        dropX = Math.max(startX + 12, Math.min(dropX, finalX - 16));

        segments.push(`L ${dropX} ${startY}`);
        segments.push(`L ${dropX} ${endY}`);
        segments.push(`L ${finalX} ${endY}`);
        segments.push(`L ${endX} ${endY}`);
      } else {
        const finalOffset = Math.max(minFinalLeg, Math.min(deltaX * 0.4, 140));
        let midX = endX - finalOffset;
        const pad = 18;
        midX = Math.max(startX + pad, Math.min(endX - minFinalLeg, midX));

        if (midX <= startX + 12) {
          const fallback = Math.max(startX + pad, endX - minFinalLeg);
          segments.push(`L ${fallback} ${startY}`);
          segments.push(`L ${fallback} ${endY}`);
        } else {
          segments.push(`L ${midX} ${startY}`);
          segments.push(`L ${midX} ${endY}`);
        }
        segments.push(`L ${endX} ${endY}`);
      }

      const d = segments.join(' ');

      next.push({
        key: `${edge.from}->${edge.to}`,
        d,
        hovered: hovered === edge.from,
        dashed: false,
        isLoser,
      });
    }

    paths = next;
  }

  function handleScroll() {
    scheduleUpdate();
  }

  onMount(() => {
    scheduleUpdate();
    resizeObserver = new ResizeObserver(() => scheduleUpdate());
    if (rootEl) resizeObserver.observe(rootEl);
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      if (resizeObserver && rootEl) resizeObserver.unobserve(rootEl);
      resizeObserver = null;
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', handleScroll, true);
    };
  });

  onDestroy(() => {
    if (frame && isBrowser) window.cancelAnimationFrame(frame);
  });

  $: (matches, scheduleUpdate());
  $: ($matchRects, scheduleUpdate());
  $: ($hoveredMatchId, scheduleUpdate());
</script>

<div class="pointer-events-none absolute inset-0 z-10" bind:this={rootEl}>
  <svg
    class="h-full w-full"
    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
    preserveAspectRatio="none"
  >
    <defs>
      <marker
        id="connector-arrow-hover"
        viewBox="0 0 10 10"
        refX="8"
        refY="5"
        markerWidth="5"
        markerHeight="5"
        orient="auto"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" fill="white" />
      </marker>
    </defs>
    <g>
      {#each paths as path (path.key)}
        <path
          d={path.d}
          fill="none"
          stroke={path.hovered
            ? 'rgba(255,255,255,1)'
            : path.isLoser
              ? 'rgba(255,255,255,0.1)'
              : 'rgba(255,255,255,0.18)'}
          stroke-width={path.hovered ? 3 : path.isLoser ? 1.8 : 2.1}
          stroke-dasharray={path.dashed ? '6 4' : undefined}
          marker-end={path.hovered && !path.isLoser
            ? 'url(#connector-arrow-hover)'
            : undefined}
          stroke-linecap="round"
          stroke-linejoin="round"
          style="transition: stroke 0.2s ease, stroke-width 0.2s ease;"
        />
      {/each}
    </g>
  </svg>
</div>

<style>
  path {
    transition:
      stroke 0.2s ease,
      stroke-width 0.2s ease,
      stroke-dashoffset 0.3s ease;
  }
</style>
