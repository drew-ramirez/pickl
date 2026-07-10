<script lang="ts">
  import type { Snippet } from 'svelte';

  const props = $props<{
    exportPreview: string;
    copyFeedback: string;
    onCopy: () => void;
    savePanel?: Snippet;
  }>();

  const exportPreview = $derived(props.exportPreview ?? '');
  const copyFeedback = $derived(props.copyFeedback ?? '');
  const onCopy = $derived(props.onCopy);
  const savePanel = $derived(props.savePanel);
</script>

<section
  class="mt-6 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-panel)] p-5"
>
  <header class="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div>
      <p class="text-xs font-semibold text-[var(--text-subtle)]">
        Live payload
      </p>
      <h3 class="text-lg font-semibold text-[var(--text-default)]">
        Export preview (auto-updates)
      </h3>
    </div>
    <div class="flex items-center gap-3">
      <button
        type="button"
        class="ui-button ui-button--sm"
        onclick={onCopy}
        disabled={!exportPreview}
      >
        Copy payload
      </button>
      {#if copyFeedback}
        <span class="status-chip status-chip--success text-xs font-semibold"
          >{copyFeedback}</span
        >
      {/if}
    </div>
  </header>

  {#if exportPreview}
    <label for="export-preview" class="sr-only">Export preview payload</label>
    <textarea
      id="export-preview"
      class="ui-textarea min-h-[32rem] w-full p-4 font-mono text-xs"
      readonly
      value={exportPreview}
    ></textarea>

    {@render savePanel?.()}
  {:else}
    <p class="text-sm text-[var(--text-muted)]">
      Run the parser to populate the live payload viewer.
    </p>
  {/if}
</section>
