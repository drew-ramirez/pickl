<script lang="ts">
  import type {
    EditableMatchPlayer,
    EditableStatValue,
    StatSection,
  } from './editable-match-stats';
  import EditableMatchStatCell from './EditableMatchStatCell.svelte';

  const props = $props<{
    section: StatSection;
    players: EditableMatchPlayer[];
    gridTemplate: string;
    onChange?: (
      playerId: string,
      field: string,
      value: EditableStatValue,
    ) => void;
  }>();
</script>

<section class="border-b border-[var(--border-default)] last:border-b-0">
  <div
    class="bg-black/35 px-4 py-2 text-[11px] font-semibold tracking-wide text-[var(--color-accent-soft)]"
  >
    {props.section.label}
  </div>

  <div class="grid" style={`grid-template-columns:${props.gridTemplate}`}>
    {#each props.section.rows as row}
      <div class="contents">
        <div
          class="border-t border-[var(--border-default)] px-4 py-2 text-sm text-white/78"
        >
          {row.label}
        </div>
        {#each props.players as player}
          <EditableMatchStatCell {player} {row} onChange={props.onChange} />
        {/each}
      </div>
    {/each}
  </div>
</section>
