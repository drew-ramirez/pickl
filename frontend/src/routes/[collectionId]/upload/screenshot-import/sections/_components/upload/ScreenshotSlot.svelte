<script lang="ts">
  import type { ScreenshotEntry } from '../../../types';

  const props = $props<{
    label: string;
    index: number;
    entry: ScreenshotEntry | null;
    dropTarget: number | null;
    onFileInput: (event: Event, index: number) => void;
    onDragOver: (event: DragEvent, index: number) => void;
    onDragLeave: (event: DragEvent, index: number) => void;
    onDrop: (event: DragEvent, index: number) => void;
    onPreview: (entry: ScreenshotEntry) => void;
    onRemove: (index: number) => void;
  }>();

  const label = $derived(props.label);
  const index = $derived(props.index);
  const entry = $derived(props.entry);
  const dropTarget = $derived(props.dropTarget);
  const onFileInput = $derived(props.onFileInput);
  const onDragOver = $derived(props.onDragOver);
  const onDragLeave = $derived(props.onDragLeave);
  const onDrop = $derived(props.onDrop);
  const onPreview = $derived(props.onPreview);
  const onRemove = $derived(props.onRemove);

  let slotInput = $state<HTMLInputElement | null>(null);

  function openFilePicker() {
    slotInput?.click();
  }

  function handleDropzoneKey(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openFilePicker();
    }
  }
</script>

<div
  class="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)]"
>
  <div class="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
    <div>
      <p class="text-sm font-semibold text-[var(--text-default)]">{label}</p>
      <p class="text-xs text-[var(--text-muted)]">
        Drop or browse a single image
      </p>
    </div>
    {#if entry}
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="ui-button ui-button--icon ui-button--ghost ui-button--sm"
          aria-label={`Preview ${label}`}
          onclick={() => onPreview(entry)}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            aria-hidden="true"
          >
            <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
          </svg>
        </button>
        <button
          type="button"
          class="ui-button ui-button--ghost ui-button--sm"
          onclick={() => onRemove(index)}
        >
          Remove
        </button>
      </div>
    {/if}
  </div>

  <div
    class={`group relative mx-3 mb-3 flex h-[250px] items-center justify-center overflow-hidden rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-panel-muted)] transition ${
      dropTarget === index
        ? 'border-[var(--color-accent)] bg-[rgba(156,106,255,0.12)]'
        : ''
    }`}
    role="button"
    tabindex="0"
    aria-label={`Drop or browse screenshot for ${label}`}
    ondragover={(event) => onDragOver(event, index)}
    ondragleave={(event) => onDragLeave(event, index)}
    ondrop={(event) => onDrop(event, index)}
    onclick={() => {
      if (!entry) openFilePicker();
    }}
    onkeydown={handleDropzoneKey}
  >
    {#if entry}
      <img
        src={entry.previewUrl}
        alt={entry.name}
        class="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <button
        type="button"
        class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/0 text-zinc-200 opacity-0 transition group-hover:bg-zinc-950/70 group-hover:opacity-100 focus:bg-zinc-950/70 focus:opacity-100"
        onclick={() => onPreview(entry)}
      >
        <span class="text-sm font-semibold">Click to preview</span>
        <span class="truncate px-4 text-xs text-[var(--text-muted)]">
          {entry.name}
        </span>
      </button>
    {:else}
      <div class="pointer-events-none text-sm text-[var(--text-muted)]">
        <p>Drop image #{index + 1} here</p>
        <p class="text-xs text-[var(--text-subtle)]">
          or press Enter to browse this slot
        </p>
      </div>
    {/if}

    <input
      bind:this={slotInput}
      type="file"
      accept="image/*"
      class="hidden"
      multiple
      onchange={(event) => onFileInput(event, index)}
    />
  </div>
</div>
