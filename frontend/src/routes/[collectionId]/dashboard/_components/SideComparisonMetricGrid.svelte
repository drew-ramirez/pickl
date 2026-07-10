<script lang="ts">
  import { sideShortLabel, type TeamSummary } from './dashboard-helpers';

  type SideComparisonCard = {
    label: string;
    left: string;
    right: string;
    leader: string;
  };

  const props = $props<{
    leftTeam: TeamSummary;
    rightTeam: TeamSummary;
    cards: SideComparisonCard[];
    showTournamentLabels: boolean;
  }>();
</script>

<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
  {#each props.cards as card}
    <article class="rounded-[8px] bg-black/18 p-3">
      <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
        {card.label}
      </p>
      <div
        class="mt-3 grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] items-stretch gap-3"
      >
        <div
          class={`min-w-0 rounded-[6px] px-3 py-2 ${
            card.leader === 'left'
              ? 'bg-[rgba(19,165,255,0.06)]'
              : 'bg-black/12'
          }`}
        >
          <p
            class="truncate text-[11px] font-semibold text-[var(--color-info)]"
          >
            {sideShortLabel(props.leftTeam, props.showTournamentLabels)}
          </p>
          <p class="mt-1 truncate text-base font-semibold text-white">
            {card.left}
          </p>
        </div>
        <div class="bg-[var(--border-default)]" aria-hidden="true"></div>
        <div
          class={`min-w-0 rounded-[6px] px-3 py-2 text-right ${
            card.leader === 'right'
              ? 'bg-[rgba(255,0,72,0.055)]'
              : 'bg-black/12'
          }`}
        >
          <p
            class="truncate text-[11px] font-semibold text-[var(--color-danger)]"
          >
            {sideShortLabel(props.rightTeam, props.showTournamentLabels)}
          </p>
          <p class="mt-1 truncate text-base font-semibold text-white">
            {card.right}
          </p>
        </div>
      </div>
    </article>
  {/each}
</div>
