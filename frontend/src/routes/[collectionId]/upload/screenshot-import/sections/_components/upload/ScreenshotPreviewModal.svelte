<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import type { ScreenshotEntry } from '../../../types';

  const props = $props<{
    entry: ScreenshotEntry | null;
    onClose: () => void;
  }>();

  const entry = $derived(props.entry);
  const onClose = $derived(props.onClose);
</script>

<ModalShell
  open={Boolean(entry)}
  title="Screenshot preview"
  {onClose}
  class="max-w-5xl"
>
  {#if entry}
    <div class="space-y-2">
      <img
        src={entry.previewUrl}
        alt={entry.name}
        class="max-h-[75vh] w-full rounded-[var(--radius-lg)] border border-[var(--border-default)] object-contain"
      />
      <p class="truncate text-center text-sm text-[var(--text-muted)]">
        {entry.name}
      </p>
    </div>
  {/if}
</ModalShell>
