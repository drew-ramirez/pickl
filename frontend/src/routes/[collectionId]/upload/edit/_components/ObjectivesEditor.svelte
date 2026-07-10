<script lang="ts">
  import type { TeamObjectives, TeamSide } from '../../screenshot-import/types';

  const objectiveSlots: Array<{ key: keyof TeamObjectives; label: string }> = [
    { key: 'towers', label: 'Towers' },
    { key: 'inhibitors', label: 'Inhibitors' },
    { key: 'barons', label: 'Barons' },
    { key: 'dragons', label: 'Dragons' },
    { key: 'heralds', label: 'Heralds' },
    { key: 'grubs', label: 'Voidgrubs' },
  ];
  const objectiveSides: TeamSide[] = ['blue', 'red'];

  const props = $props<{
    objectives: Record<TeamSide, TeamObjectives>;
    onChange: (
      side: TeamSide,
      key: keyof TeamObjectives,
      value: string,
    ) => void;
  }>();
</script>

<section
  class="mb-6 rounded-2xl border border-slate-800/70 bg-slate-950/70 p-4 shadow-lg shadow-slate-950/30"
>
  <header class="mb-3 flex items-center justify-between gap-3">
    <div>
      <p
        class="text-[10px] font-semibold tracking-[0.35em] text-slate-500 uppercase"
      >
        Objectives
      </p>
      <p class="text-xs text-slate-400">
        Adjust team objective totals before exporting.
      </p>
    </div>
  </header>
  <div class="grid gap-4 md:grid-cols-2">
    {#each objectiveSides as side}
      <div class="rounded-xl border border-slate-800/70 bg-slate-950/60 p-4">
        <div
          class={`mb-3 text-sm font-semibold ${side === 'blue' ? 'text-cyan-100' : 'text-rose-100'}`}
        >
          {side === 'blue' ? 'Blue Side' : 'Red Side'}
        </div>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {#each objectiveSlots as objective}
            <label class="flex flex-col gap-1 text-[10px] text-slate-300">
              <span>{objective.label}</span>
              <input
                type="number"
                min="0"
                class="h-8 w-full rounded-md border border-slate-800/60 bg-slate-950/50 px-2 text-[12px] text-slate-100 outline-none focus:border-pink-500"
                value={props.objectives[side][objective.key]}
                oninput={(event) =>
                  props.onChange(
                    side,
                    objective.key,
                    (event.currentTarget as HTMLInputElement).value,
                  )}
              />
            </label>
          {/each}
        </div>
      </div>
    {/each}
  </div>
</section>
