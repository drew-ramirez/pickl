<!-- src/routes/dev/screenshot-import/sections/ParserRunSection.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  const p = $props<{
    parserRunning: boolean;
    parserError: string | null;
    exportPreview: string;
    copyFeedback: string;
  }>();

  const parserRunning = $derived(p.parserRunning);
  const parserError = $derived(p.parserError);
  const exportPreview = $derived(p.exportPreview);
  const copyFeedback = $derived(p.copyFeedback);

  const dispatch = createEventDispatcher();

  const runParser = () => dispatch('run');
  const copyPayload = () => dispatch('copy');
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
  <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 3</p>
      <h2 class="text-xl font-semibold text-slate-50">Run screenshot parser</h2>
      <p class="text-xs text-slate-400">
        This uploads the four screenshots and the config you authored above. When it finishes, copy the JSON payload.
      </p>
    </div>
    <button
      type="button"
      class={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
        parserRunning
          ? 'border-slate-700 bg-slate-800/70 text-slate-400'
          : 'border-pink-600/60 bg-pink-600/20 text-pink-100 hover:border-pink-400 hover:bg-pink-600/30'
      }`}
      disabled={parserRunning}
      onclick={runParser}
    >
      {parserRunning ? 'Running parser...' : 'Run parser'}
    </button>
  </header>

  {#if parserRunning}
    <div class="mb-4 space-y-2">
      <div class="relative h-2 overflow-hidden rounded-full bg-slate-900/80">
        <div class="progress-bar"></div>
      </div>
      <p class="text-xs text-slate-500">Uploading screenshots and executing the CV pipeline...</p>
    </div>
  {/if}

  {#if parserError}
    <p class="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{parserError}</p>
  {/if}

  <div class="mt-6 space-y-3">
    <div class="flex items-center gap-3">
      <button
        type="button"
        class="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
        onclick={copyPayload}
        disabled={!exportPreview}
      >
        Copy payload
      </button>
      {#if copyFeedback}
        <span class="text-xs font-semibold text-emerald-300">{copyFeedback}</span>
      {/if}
    </div>
    {#if exportPreview}
      <textarea class="h-64 w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-xs font-mono text-pink-100" readonly value={exportPreview}></textarea>
    {:else}
      <p class="text-sm text-slate-500">Run the parser to populate the JSON preview.</p>
    {/if}
  </div>
</section>

<style>
  @keyframes parser-progress {
    0% {
      transform: translateX(-100%);
    }
    60% {
      transform: translateX(20%);
    }
    100% {
      transform: translateX(120%);
    }
  }

  .progress-bar {
    position: absolute;
    inset: 0;
    width: 200%;
    background: linear-gradient(90deg, rgba(236, 72, 153, 0) 0%, rgba(236, 72, 153, 0.8) 50%, rgba(236, 72, 153, 0) 100%);
    animation: parser-progress 1.2s ease-in-out infinite;
  }
</style>
