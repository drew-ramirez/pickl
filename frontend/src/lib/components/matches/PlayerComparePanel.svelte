<script lang="ts">
  import BalancedBar from './BalancedBar.svelte';
  import type { PlayerLine } from '$lib/types/matches';
  import ChampionIcon from '../icons/ChampionIcon.svelte';

  const props = $props<{ players: PlayerLine[] }>();
  const players = $derived(props.players ?? []);

  let leftIndex = $state(0);
  let rightIndex = $state(1);

  $effect(() => {
    const li = players.findIndex((p: PlayerLine) => p.team === 'Blue Side');
    const ri = players.findIndex((p: PlayerLine) => p.team === 'Red Side');
    leftIndex = li >= 0 ? li : 0;
    rightIndex = ri >= 0 ? ri : Math.min(1, Math.max(0, players.length - 1));
  });

  const left = $derived(players[leftIndex]);
  const right = $derived(players[rightIndex]);

  function label(p: PlayerLine | undefined) {
    return p ? `${p.team} • ${p.summoner} (${p.champion})` : '';
  }
  function fmt(n: number | undefined) {
    return Math.round(n ?? 0).toLocaleString();
  }
  function kdaStr(p?: PlayerLine) {
    if (!p) return '0/0/0 (0.0)';
    return `${p.k}/${p.d}/${p.a} (${p.kdaRatio.toFixed(1)})`;
  }
  function swap() {
    const t = leftIndex;
    leftIndex = rightIndex;
    rightIndex = t;
  }
</script>

<div class="surface-card p-3">
  <h3 class="mb-3 text-xs font-semibold text-[var(--color-accent)]">
    Compare players
  </h3>

  <div class="mb-3 grid grid-cols-2 items-center gap-3">
    <div class="flex items-center gap-2">
      <ChampionIcon
        champion={left?.champion}
        class="h-8 w-8 shrink-0"
        imageClass="object-cover"
        variant="square"
        framed={true}
      />
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold text-white">
          {left?.summoner}
        </p>
        <p class="truncate text-xs text-[var(--color-info)]">
          {left?.team} • {left?.champion}
        </p>
      </div>
    </div>

    <div class="flex items-center justify-end gap-2">
      <div class="min-w-0 text-right">
        <p class="truncate text-sm font-semibold text-white">
          {right?.summoner}
        </p>
        <p class="truncate text-xs text-[var(--color-danger)]">
          {right?.team} • {right?.champion}
        </p>
      </div>
      <ChampionIcon
        champion={right?.champion}
        class="h-8 w-8 shrink-0"
        imageClass="object-cover"
        variant="square"
        framed={true}
      />
    </div>
  </div>

  <div class="mb-3 grid grid-cols-2 gap-3">
    <select class="ui-select" bind:value={leftIndex}>
      {#each players as p, i}<option value={i}>{label(p)}</option>{/each}
    </select>

    <div class="flex items-center gap-2">
      <select class="ui-select" bind:value={rightIndex}>
        {#each players as p, i}<option value={i}>{label(p)}</option>{/each}
      </select>
      <button type="button" class="ui-button" onclick={swap}>Swap</button>
    </div>
  </div>

  <div class="space-y-3">
    <div>
      <div class="mb-1 text-center text-[11px] font-semibold text-white/70">
        Damage to Champs
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {fmt(left?.damageToChamps)}
        </div>
        <div class="grow">
          <BalancedBar
            left={left?.damageToChamps ?? 0}
            right={right?.damageToChamps ?? 0}
          />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {fmt(right?.damageToChamps)}
        </div>
      </div>
    </div>

    <div>
      <div
        class="mb-1 text-center text-[11px] font-semibold text-[var(--color-warning)]"
      >
        Gold
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {fmt(left?.gold)}
        </div>
        <div class="grow">
          <BalancedBar left={left?.gold ?? 0} right={right?.gold ?? 0} />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {fmt(right?.gold)}
        </div>
      </div>
    </div>

    <div>
      <div class="mb-1 text-center text-[11px] font-semibold text-white/70">
        CS
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {fmt(left?.cs)}
        </div>
        <div class="grow">
          <BalancedBar left={left?.cs ?? 0} right={right?.cs ?? 0} />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {fmt(right?.cs)}
        </div>
      </div>
      <div class="mt-0.5 text-center text-[11px] text-white/45">
        ({left?.csPerMin.toFixed(1) ?? '0.0'}/m vs {right?.csPerMin.toFixed(
          1,
        ) ?? '0.0'}/m)
      </div>
    </div>

    <div>
      <div
        class="mb-1 text-center text-[11px] font-semibold text-[var(--color-accent)]"
      >
        KDA
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {kdaStr(left)}
        </div>
        <div class="grow">
          <BalancedBar
            left={left?.kdaRatio ?? 0}
            right={right?.kdaRatio ?? 0}
          />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {kdaStr(right)}
        </div>
      </div>
    </div>

    <div>
      <div class="mb-1 text-center text-[11px] font-semibold text-white/70">
        Objective damage
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {fmt(left?.objectiveDamage)}
        </div>
        <div class="grow">
          <BalancedBar
            left={left?.objectiveDamage ?? 0}
            right={right?.objectiveDamage ?? 0}
          />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {fmt(right?.objectiveDamage)}
        </div>
      </div>
    </div>

    <div>
      <div class="mb-1 text-center text-[11px] font-semibold text-white/70">
        Vision score
      </div>
      <div class="flex items-center gap-3">
        <div class="w-24 text-right text-[12px] font-semibold text-white">
          {fmt(left?.visionScore)}
        </div>
        <div class="grow">
          <BalancedBar
            left={left?.visionScore ?? 0}
            right={right?.visionScore ?? 0}
          />
        </div>
        <div class="w-24 text-[12px] font-semibold text-white">
          {fmt(right?.visionScore)}
        </div>
      </div>
    </div>
  </div>
</div>
