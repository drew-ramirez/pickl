<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import ScreenshotPreviewModal from './_components/upload/ScreenshotPreviewModal.svelte';
  import ScreenshotSlot from './_components/upload/ScreenshotSlot.svelte';
  import type { ScreenshotEntry } from '../types';

  const props = $props<{
    screenshots: Array<ScreenshotEntry | null>;
  }>();

  const screenshots = $derived(props.screenshots);

  const dispatch = createEventDispatcher<{
    setScreenshot: { index: number; entry: ScreenshotEntry };
    remove: { index: number };
    clearAll: void;
  }>();

  const uuid = () =>
    crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;
  const slotLabels = ['Scoreboard', 'Stat 1', 'Stat 2', 'Stat 3'];

  let dropTarget = $state<number | null>(null);
  let previewEntry = $state<ScreenshotEntry | null>(null);

  const setScreenshot = (index: number, entry: ScreenshotEntry) => {
    dispatch('setScreenshot', { index, entry });
  };

  const ingestFiles = (list: FileList | File[], startIndex: number) => {
    const rawFiles = Array.from(list ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (!rawFiles.length) return;
    let slot = startIndex;
    rawFiles.slice(0, slotLabels.length - startIndex).forEach((file) => {
      const entry: ScreenshotEntry = {
        id: uuid(),
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
        file,
      };
      setScreenshot(slot, entry);
      slot += 1;
    });
  };

  const handleSlotFileInput = (event: Event, index: number) => {
    const target = event.currentTarget as HTMLInputElement | null;
    if (!target?.files?.length) return;
    ingestFiles(target.files, index);
    target.value = '';
  };

  const handleSlotDragOver = (event: DragEvent, index: number) => {
    event.preventDefault();
    dropTarget = index;
  };

  const handleSlotDragLeave = (event: DragEvent, index: number) => {
    event.preventDefault();
    const related = event.relatedTarget as HTMLElement | null;
    const current = event.currentTarget as HTMLElement | null;
    if (!current) return;
    if (!related || !current.contains(related)) {
      dropTarget = dropTarget === index ? null : dropTarget;
    }
  };

  const handleSlotDrop = (event: DragEvent, index: number) => {
    event.preventDefault();
    dropTarget = null;
    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    ingestFiles(files, index);
  };

  const remove = (index: number) => {
    dispatch('remove', { index });
  };

  const openPreview = (entry: ScreenshotEntry) => {
    previewEntry = entry;
  };

  const closePreview = () => {
    previewEntry = null;
  };

  const handleGlobalFileInput = (event: Event) => {
    const target = event.currentTarget as HTMLInputElement | null;
    if (!target?.files?.length) return;

    const nextEmpty = screenshots.findIndex((s: ScreenshotEntry | null) => !s);
    if (nextEmpty === -1) {
      target.value = '';
      return;
    }

    ingestFiles(target.files, nextEmpty);
    target.value = '';
  };

  const clearAll = () => {
    dispatch('clearAll');
  };
</script>

<svelte:window
  onkeydown={(event) => {
    if (previewEntry && event.key === 'Escape') {
      closePreview();
    }
  }}
/>

<Panel
  title="Upload screenshots"
  description="Upload scoreboard and stat screenshots for parsing."
>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-[var(--text-muted)]">PNG / JPG / etc.</p>
      <div class="flex items-center gap-2">
        <label class="ui-button">
          Browse files
          <input
            type="file"
            accept="image/*"
            multiple
            class="hidden"
            onchange={handleGlobalFileInput}
          />
        </label>
        <button
          type="button"
          class="ui-button ui-button--ghost"
          onclick={clearAll}
        >
          Clear all
        </button>
      </div>
    </div>

    <div class="grid gap-4 md:grid-cols-2">
      {#each slotLabels as label, index}
        <ScreenshotSlot
          {label}
          {index}
          entry={screenshots[index]}
          {dropTarget}
          onFileInput={handleSlotFileInput}
          onDragOver={handleSlotDragOver}
          onDragLeave={handleSlotDragLeave}
          onDrop={handleSlotDrop}
          onPreview={openPreview}
          onRemove={remove}
        />
      {/each}
    </div>
  </div>
</Panel>

<ScreenshotPreviewModal entry={previewEntry} onClose={closePreview} />
