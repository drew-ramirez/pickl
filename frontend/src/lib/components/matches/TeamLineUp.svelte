<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { TeamSummary } from '$lib/types/matches';

  const props = $props<{
    team: TeamSummary;
    label: 'BLUE' | 'RED';
    accent?: 'blue' | 'red';
  }>();

  const team = $derived(props.team);
  const label = $derived(props.label);
  const accent = $derived(props.accent ?? (label === 'BLUE' ? 'blue' : 'red'));

  const badgeClass = $derived(
    accent === 'blue'
      ? 'border-[rgba(19,165,255,0.4)] bg-[rgba(19,165,255,0.12)] text-[var(--color-info)]'
      : 'border-[rgba(255,0,72,0.4)] bg-[rgba(255,0,72,0.12)] text-[var(--color-danger)]',
  );

  const edgeClass = $derived(label === 'BLUE' ? 'self-start' : 'self-end');

  const players = $derived(team.players ?? []);
</script>

<div class="flex w-full flex-col items-center">
  <span
    class={`mb-2 rounded-md border px-2 py-0.5 text-[10px] font-bold ${badgeClass} ${edgeClass}`}
  >
    {label}
  </span>
  <!-- 5 icons with names underneath centered -->
  <ul class="grid w-full grid-cols-5 items-start gap-x-6 gap-y-1">
    {#each players as p}
      <li class="flex flex-col items-center">
        <ChampionIcon
          champion={p.champion}
          class="h-11 w-11 shrink-0"
          imageClass="object-cover"
          variant="square"
          framed={true}
        />
        <span
          class="mt-1 block w-20 truncate text-center text-[11px] font-medium text-white/78"
          title={p.summoner}
        >
          {p.summoner}
        </span>
      </li>
    {/each}
  </ul>
</div>
