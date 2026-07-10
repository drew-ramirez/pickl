<script lang="ts">
  import type { ObjectiveKey, TeamObjectives, TeamSide } from '../../../types';
  import { OBJECTIVE_KEYS } from '../../../domain';

  const labels: Record<ObjectiveKey, string> = {
    towers: 'Towers',
    inhibitors: 'Inhibitors',
    barons: 'Barons',
    dragons: 'Dragons',
    heralds: 'Heralds',
    grubs: 'Voidgrubs',
  };

  const sides: TeamSide[] = ['blue', 'red'];

  const props = $props<{
    objectives: Record<TeamSide, TeamObjectives>;
    onChange: (side: TeamSide, key: ObjectiveKey, value: string) => void;
  }>();

  const objectives = $derived(props.objectives);
  const onChange = $derived(props.onChange);
</script>

<section
  class="rounded-[8px] border border-[var(--border-default)] bg-black/25 p-4"
>
  <div class="mb-3">
    <p class="text-sm font-semibold text-[var(--text-default)]">
      Parsed objectives
    </p>
    <p class="text-xs text-[var(--text-muted)]">
      Verify team totals from the scoreboard before saving.
    </p>
  </div>

  <div class="grid gap-3 lg:grid-cols-2">
    {#each sides as side}
      <div
        class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel)] p-3"
      >
        <p
          class={`mb-3 text-sm font-semibold ${
            side === 'blue'
              ? 'text-[var(--color-info)]'
              : 'text-[var(--color-danger)]'
          }`}
        >
          {side === 'blue' ? 'Blue Side' : 'Red Side'}
        </p>

        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {#each OBJECTIVE_KEYS as key}
            <label class="ui-label gap-1">
              {labels[key]}
              <input
                type="number"
                min="0"
                class="ui-input h-9 w-full"
                value={objectives[side][key]}
                oninput={(event) =>
                  onChange(
                    side,
                    key,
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
