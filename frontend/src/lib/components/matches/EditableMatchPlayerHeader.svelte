<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { EditableMatchPlayer } from './editable-match-stats';

  const props = $props<{
    player: EditableMatchPlayer;
    pendingPlayerSwap: string | null;
    pendingStatsSwap: string | null;
    onSwapStats?: (playerId: string) => void;
    onSwapPlayer?: (playerId: string) => void;
  }>();

  function teamAccent(player: EditableMatchPlayer): string {
    return player.team === 'Blue Side'
      ? 'bg-[rgba(19,165,255,0.16)] text-[var(--color-info)] ring-[rgba(19,165,255,0.42)]'
      : 'bg-[rgba(255,0,72,0.16)] text-[var(--color-danger)] ring-[rgba(255,0,72,0.42)]';
  }

  function playerMeta(player: EditableMatchPlayer) {
    return `${player.summoner} - ${player.champion}`;
  }
</script>

<div class="flex flex-col items-center gap-1">
  <button
    type="button"
    class={`rounded-lg ring-1 ${teamAccent(props.player)} p-0`}
    onclick={() => props.onSwapPlayer?.(props.player.id)}
    title="Click to swap champion and summoner rows"
    aria-label={`Swap champion and summoner rows for ${props.player.summoner}`}
    aria-pressed={props.pendingPlayerSwap === props.player.id}
  >
    <ChampionIcon
      champion={props.player.champion}
      variant="square"
      framed={true}
      class="h-12 w-12 shrink-0 overflow-hidden rounded-lg"
      imageClass="object-cover"
      placeholderClass="text-[10px]"
    />
  </button>
  <div
    class="w-full truncate text-center text-[11px] leading-tight font-semibold text-white"
    title={playerMeta(props.player)}
  >
    {props.player.summoner}
  </div>
  <div class="text-[10px] tracking-wide text-white/45">
    {props.player.champion}
  </div>
  <div class="flex gap-1 text-[10px] text-white/50">
    <button
      type="button"
      class={`rounded border px-2 py-0.5 ${
        props.pendingStatsSwap === props.player.id
          ? 'border-[var(--color-accent)] text-[var(--text-default)]'
          : 'border-[var(--border-default)]'
      }`}
      onclick={() => props.onSwapStats?.(props.player.id)}
      title="Swap stats block"
      aria-pressed={props.pendingStatsSwap === props.player.id}
    >
      Swap stats
    </button>
  </div>
</div>
