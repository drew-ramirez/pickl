<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { ScreenshotEntry } from '../types';

  const p = $props<{
    screenshots: ScreenshotEntry[];
  }>();

  const screenshots = $derived(p.screenshots);

  const dispatch = createEventDispatcher();

  const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;

  let dropActive = $state(false);

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    dropActive = true;
  };

  const handleDragLeave = (event: DragEvent) => {
    event.preventDefault();
    dropActive = false;
  };

  const handleDrop = async (event: DragEvent) => {
    event.preventDefault();
    dropActive = false;
    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    await ingestFiles(files);
  };

  const handleFileInput = async (event: Event) => {
    const target = event.currentTarget as HTMLInputElement | null;
    if (!target?.files?.length) return;
    await ingestFiles(target.files);
    target.value = '';
  };

  const ingestFiles = async (list: FileList | File[]) => {
    const rawFiles = Array.from(list ?? []).filter((file) => file.type.startsWith('image/'));
    if (!rawFiles.length) return;
    const usableFiles = rawFiles.slice(0, 4);
    const entries: ScreenshotEntry[] = usableFiles.map((file) => ({
      id: uuid(),
      name: file.name,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
      file
    }));

    dispatch('ingest', entries);
  };

  const remove = (index: number) => {
    dispatch('remove', { index });
  };
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
  <header class="mb-6 space-y-2">
    <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 1</p>
    <h1 class="text-2xl font-semibold text-slate-50">Upload scoreboard + stat screenshots</h1>
    <p class="text-sm text-slate-400">
      Drop or browse the four images (scoreboard and stats tabs). These stay on-device until you run the parser.
    </p>
  </header>

  <div
    class={`relative flex min-h-[140px] flex-col items-center justify-center rounded-2xl border-2 border-dashed transition ${
      dropActive ? 'border-pink-500 bg-pink-500/10' : 'border-slate-800 bg-slate-900/40'
    }`}
    ondragover={handleDragOver}
    ondragleave={handleDragLeave}
    ondrop={handleDrop}
    role="button"
    tabindex="0"
    aria-label="Upload scoreboard screenshots"
  >
    <div class="text-center">
      <p class="text-base font-semibold text-slate-100">Drag screenshots here</p>
      <p class="text-sm text-slate-400">PNG, JPG or WebP - up to 4 images</p>
    </div>
    <div class="mt-4 flex items-center gap-3">
      <label
        class="cursor-pointer rounded-lg border border-pink-500/60 bg-pink-500/20 px-4 py-2 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/30"
      >
        Browse files
        <input type="file" accept="image/*" class="hidden" multiple onchange={handleFileInput} />
      </label>
      {#if dropActive}
        <span class="rounded-full bg-pink-500/10 px-3 py-1 text-[11px] text-pink-100">Release to upload</span>
      {/if}
    </div>
  </div>

  <div class="mt-6 grid gap-4 md:grid-cols-2">
    {#each ['Scoreboard', 'Stat 1', 'Stat 2', 'Stat 3'] as label, index}
      <div class="flex min-h-[180px] flex-col gap-3 rounded-xl border border-slate-800/70 bg-slate-900/40 p-4">
        <div class="flex items-center justify-between gap-2">
          <p class="text-sm font-semibold text-slate-100">{label}</p>
          {#if screenshots[index]}
            <button
              type="button"
              class="text-xs text-pink-200 hover:text-pink-100"
              onclick={() => remove(index)}
            >
              Remove
            </button>
          {/if}
        </div>
        {#if screenshots[index]}
          <img src={screenshots[index].previewUrl} alt={screenshots[index].name} class="h-32 w-full rounded-lg object-cover" />
          <p class="truncate text-[10px] text-slate-500">{screenshots[index].name}</p>
        {:else}
          <div
            class="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-700/60 bg-slate-950/40 text-[11px] text-slate-500"
          >
            Drop image #{index + 1} here
          </div>
        {/if}
      </div>
    {/each}
  </div>
</section>
