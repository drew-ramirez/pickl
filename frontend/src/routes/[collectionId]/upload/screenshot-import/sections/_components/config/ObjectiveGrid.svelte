<script lang="ts">
  import type {
    ObjectiveKey,
    ObjectiveSlot,
    TeamObjectives,
    TeamSide,
  } from '../../../types';

  const props = $props<{
    side: TeamSide;
    objectives: TeamObjectives;
    slots: ObjectiveSlot[];
    onUpdate: (side: TeamSide, key: ObjectiveKey, value: string) => void;
  }>();

  const side = $derived(props.side);
  const objectives = $derived(props.objectives);
  const slots = $derived(props.slots);
  const onUpdate = $derived(props.onUpdate);
</script>

<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
  {#each slots as obj}
    <label class="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
      <span>{obj.label}</span>
      <input
        type="number"
        min="0"
        class="ui-input h-7 text-xs"
        value={objectives?.[obj.key] ?? ''}
        oninput={(event) =>
          onUpdate(
            side,
            obj.key,
            (event.currentTarget as HTMLInputElement).value,
          )}
      />
    </label>
  {/each}
</div>
