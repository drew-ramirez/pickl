<script lang="ts">
  import { rankIconForRank } from '$lib/utils/draft-assets';

  const props = $props<{
    rank: string | null | undefined;
    label?: string;
    decorative?: boolean;
    class?: string;
  }>();

  const rank = $derived(props.rank);
  const decorative = $derived(props.decorative ?? true);
  const className = $derived(props.class ?? '');
  const icon = $derived(rankIconForRank(rank));
  const label = $derived(props.label ?? `${rank ?? 'Unranked'} rank`);
</script>

{#if decorative}
  <img
    class={`draft-rank-icon ${className}`}
    src={icon}
    alt=""
    aria-hidden="true"
    draggable="false"
  />
{:else}
  <img
    class={`draft-rank-icon ${className}`}
    src={icon}
    alt={label}
    draggable="false"
  />
{/if}

<style>
  .draft-rank-icon {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }
</style>
