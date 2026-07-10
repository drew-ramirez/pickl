<script lang="ts">
  import type {
    EditableMatchPlayer,
    EditableStatValue,
    StatRow,
  } from './editable-match-stats';
  import { getStatValue } from './editable-match-stats';

  const props = $props<{
    player: EditableMatchPlayer;
    row: StatRow;
    onChange?: (
      playerId: string,
      field: string,
      value: EditableStatValue,
    ) => void;
  }>();

  const value = $derived(getStatValue(props.player, props.row));
  const isCheckbox = $derived(props.row.control === 'checkbox');
</script>

<div
  class="border-t border-[var(--border-default)] px-4 py-2 text-center text-sm"
>
  {#if isCheckbox}
    <input
      type="checkbox"
      class="h-4 w-4 accent-[var(--color-accent)]"
      checked={Boolean(value)}
      onchange={(event) =>
        props.onChange?.(
          props.player.id,
          props.row.field,
          (event.currentTarget as HTMLInputElement).checked,
        )}
    />
  {:else}
    <input
      type="text"
      value={String(value ?? '')}
      class="w-full border border-[var(--border-default)] bg-black/45 px-2 py-1 text-center text-sm text-white outline-none focus:border-[var(--color-accent)]"
      oninput={(event) =>
        props.onChange?.(
          props.player.id,
          props.row.field,
          (event.currentTarget as HTMLInputElement).value,
        )}
    />
  {/if}
</div>
