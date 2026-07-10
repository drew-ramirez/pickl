<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';

  type StageFormatOption = {
    value: string;
    label: string;
  };

  const props = $props<{
    open: boolean;
    draftedTeamCount: number;
    collectionId: string;
    tournamentName: string;
    stageName: string;
    stageFormat: string;
    stageFormatOptions: readonly StageFormatOption[];
    saving: boolean;
    success: boolean;
    error: string | null;
    createdTournamentId: string | null;
    onClose: () => void;
    onSubmit: () => void;
    onTournamentNameChange: (value: string) => void;
    onStageNameChange: (value: string) => void;
    onStageFormatChange: (value: string) => void;
  }>();

  const open = $derived(props.open);
  const draftedTeamCount = $derived(props.draftedTeamCount);
  const collectionId = $derived(props.collectionId);
  const tournamentName = $derived(props.tournamentName);
  const stageName = $derived(props.stageName);
  const stageFormat = $derived(props.stageFormat);
  const stageFormatOptions = $derived(props.stageFormatOptions);
  const saving = $derived(props.saving);
  const success = $derived(props.success);
  const error = $derived(props.error);
  const createdTournamentId = $derived(props.createdTournamentId);
  const bracketUrl = $derived(
    `/${collectionId}/bracket/live${createdTournamentId ? `?tournamentId=${createdTournamentId}` : ''}`,
  );

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    props.onSubmit();
  }
</script>

{#snippet draftModalActions()}
  <button
    type="button"
    class="ui-button ui-button--ghost"
    onclick={props.onClose}>Cancel</button
  >
  <button
    type="submit"
    form="save-draft-form"
    class="ui-button ui-button--success"
    disabled={saving || success}
  >
    {#if saving}
      Saving...
    {:else if success}
      Saved
    {:else}
      Save Tournament
    {/if}
  </button>
{/snippet}

<ModalShell
  {open}
  title="Save Draft as Tournament"
  description={`All ${draftedTeamCount} teams are filled. Name the tournament and choose a bracket format to publish it.`}
  onClose={props.onClose}
  class="max-w-lg"
  actions={draftModalActions}
>
  <form id="save-draft-form" class="space-y-4" onsubmit={handleSubmit}>
    <label class="ui-label" for="save-draft-tournament-name">
      Tournament Name
      <input
        id="save-draft-tournament-name"
        class="ui-input"
        type="text"
        placeholder="e.g. Tiewhy TCS Winter 2025"
        value={tournamentName}
        required
        maxlength={120}
        oninput={(event) =>
          props.onTournamentNameChange(
            (event.currentTarget as HTMLInputElement).value,
          )}
      />
    </label>

    <div class="grid gap-4 md:grid-cols-2">
      <label class="ui-label" for="save-draft-stage-name">
        Stage Name
        <input
          id="save-draft-stage-name"
          class="ui-select"
          type="text"
          placeholder="Main Stage"
          value={stageName}
          required
          maxlength={80}
          oninput={(event) =>
            props.onStageNameChange(
              (event.currentTarget as HTMLInputElement).value,
            )}
        />
      </label>
      <label class="ui-label" for="save-draft-stage-format">
        Bracket Format
        <select
          id="save-draft-stage-format"
          class="ui-input"
          value={stageFormat}
          onchange={(event) =>
            props.onStageFormatChange(
              (event.currentTarget as HTMLSelectElement).value,
            )}
        >
          {#each stageFormatOptions as option}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      </label>
    </div>

    {#if error}
      <p class="status-chip status-chip--danger text-sm" role="alert">
        {error}
      </p>
    {/if}

    {#if success}
      <div
        class="space-y-3 rounded-md border border-[rgba(0,255,89,0.34)] bg-[rgba(0,255,89,0.08)] p-4 text-sm text-white"
        role="status"
        aria-live="polite"
      >
        <p>
          Tournament saved! You can continue drafting or head over to set up the
          bracket.
        </p>
        <a
          class="inline-flex items-center gap-2 text-sm text-[var(--text-default)] underline decoration-[var(--border-strong)] hover:text-[var(--color-accent)]"
          href={bracketUrl}
        >
          Go generate a Bracket
          <span aria-hidden="true">-&gt;</span>
        </a>
      </div>
    {/if}
  </form>
</ModalShell>
