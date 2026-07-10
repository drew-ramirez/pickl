<script lang="ts">
  const p = $props<{
    teamCount: number;
    canEdit: boolean;
    canSaveTournament: boolean;
    onAddTeam: () => void;
    onRemoveLastTeam: () => void;
    onReset: () => void;
    onSave: () => void;
  }>();
</script>

<div class="flex flex-wrap items-center justify-end gap-2">
  <button
    type="button"
    class="ui-button ui-button--sm"
    onclick={p.onAddTeam}
    disabled={!p.canEdit}
    title={p.canEdit ? 'Add team' : 'Sign in as collection admin to edit teams'}
  >
    Add Team
  </button>
  <button
    type="button"
    class="ui-button ui-button--secondary ui-button--sm"
    onclick={p.onRemoveLastTeam}
    disabled={!p.canEdit || p.teamCount <= 1}
    title={p.canEdit
      ? 'Remove last team'
      : 'Sign in as collection admin to edit teams'}
  >
    Remove Last
  </button>
  <button
    type="button"
    class="ui-button ui-button--ghost ui-button--sm"
    onclick={p.onReset}
    disabled={!p.canEdit}
  >
    Reset
  </button>
  <button
    type="button"
    class="ui-button ui-button--success ui-button--sm"
    onclick={p.onSave}
    disabled={!p.canSaveTournament}
    title={p.canSaveTournament
      ? 'Save drafted teams as a tournament'
      : 'Fill every team slot to save'}
  >
    Save
  </button>
</div>
