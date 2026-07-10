<script lang="ts">
  import type { Player } from '$lib/types/player';
  import { draggingPlayer } from '$lib/stores/dnd';

  export let player: Player;
  export let readOnly = false;

  const tierStyles: Record<string, string> = {
    iron: 'border-[rgba(205,211,248,0.24)] bg-black/35 text-white/70',
    bronze: 'border-amber-700/70 bg-amber-700/15 text-amber-200',
    silver: 'border-[rgba(205,211,248,0.24)] bg-black/35 text-white/70',
    gold: 'border-[var(--color-warning)] bg-[rgba(255,224,146,0.12)] text-[var(--color-warning)]',
    platinum: 'border-emerald-500/70 bg-emerald-500/12 text-emerald-200',
    diamond: 'border-sky-500/70 bg-sky-500/12 text-sky-200',
    master:
      'border-[var(--color-accent)] bg-[rgba(156,106,255,0.14)] text-[var(--color-accent-soft)]',
    grandmaster:
      'border-[var(--color-danger)] bg-[rgba(255,0,72,0.13)] text-rose-200',
    challenger:
      'border-[var(--color-info)] bg-[rgba(19,165,255,0.14)] text-sky-100',
    unranked:
      'border-[var(--border-default)] bg-black/30 text-[var(--text-muted)]',
  };

  const deriveRankTier = (rank: string) => {
    if (!rank) return 'unranked';
    const match = rank.trim().toLowerCase().split(' ')[0];
    return tierStyles[match] ? match : 'unranked';
  };

  const getBadgeClass = (rank: string) =>
    `rounded-md border font-medium ${tierStyles[deriveRankTier(rank)]}`;

  const onDragStart = (e: DragEvent) => {
    if (readOnly) {
      e.preventDefault();
      return;
    }
    e.dataTransfer?.setData('text/plain', player.riotId);
    draggingPlayer.set(player);
  };

  const onDragEnd = () => {
    if (readOnly) return;
    draggingPlayer.set(null);
  };
</script>

<article
  class={`surface-card flex flex-col gap-2 p-3 transition ${
    readOnly
      ? 'cursor-default opacity-80'
      : 'cursor-grab hover:border-[var(--color-accent)] hover:shadow-[0_0_18px_rgba(156,106,255,0.16)] active:cursor-grabbing'
  }`}
  draggable={!readOnly}
  ondragstart={onDragStart}
  ondragend={onDragEnd}
>
  <header class="flex items-start justify-between gap-2">
    <div class="space-y-1">
      <h3 class="text-sm font-semibold text-white">{player.twitchUsername}</h3>
      <p class="text-[10px] text-white/55">{player.riotId}</p>
    </div>
    <div class="flex flex-col items-end gap-2">
      <span
        class={`${getBadgeClass(player.lastRank)} px-2.5 py-0.5 text-[10px]`}
      >
        Current {player.lastRank || 'Unranked'}
      </span>
      <span
        class={`${getBadgeClass(player.peakRank)} px-2.5 py-0.5 text-[10px]`}
      >
        Peak {player.peakRank || 'Unranked'}
      </span>
    </div>
  </header>

  <div class="flex flex-wrap gap-1.5 text-[10px] text-white/65">
    <span
      class="rounded-md border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] px-2 py-1 text-white"
    >
      Primary / {player.primaryRole}
    </span>
    {#if player.secondaryRole !== 'N/A'}
      <span
        class="rounded-md border border-[var(--border-default)] bg-black/30 px-2 py-1"
      >
        Secondary / {player.secondaryRole}
      </span>
    {/if}
  </div>

  {#if player.notes}
    <p class="text-[11px] leading-snug text-[var(--text-muted)]">
      {player.notes}
    </p>
  {/if}
</article>
