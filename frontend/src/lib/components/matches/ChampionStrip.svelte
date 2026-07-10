<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { TeamSummary } from '$lib/types/matches';
  const props = $props<{
    team: TeamSummary;
    size?: number;
    framed?: boolean;
  }>();

  const size = $derived(props.size ?? 36);
  const framed = $derived(props.framed ?? true);
  const players = $derived((props.team?.players ?? []).slice(0, 5));
</script>

<div class="flex items-center gap-1.5">
  {#each players as p}
    <ChampionIcon
      champion={p.champion}
      variant="square"
      alt={`${p.champion} - ${p.summoner}`}
      lazy={true}
      {framed}
      class="h-9 w-9 shrink-0 overflow-hidden rounded-md"
      imageClass="object-cover"
      placeholderClass="text-[10px]"
    />
  {/each}
</div>
