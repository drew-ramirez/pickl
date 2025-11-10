<!-- src/routes/dev/screenshot-import/sections/ParserRunSection.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  const p = $props<{
    parserRunning: boolean;
    parserError: string | null;
  }>();

  const parserRunning = $derived(p.parserRunning);
  const parserError = $derived(p.parserError);

  const dispatch = createEventDispatcher();

  const runParser = () => dispatch('run');
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
  <header class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 3</p>
      <h2 class="text-xl font-semibold text-slate-50">Run screenshot parser</h2>
      <p class="text-xs text-slate-400">
        This uploads the four screenshots and the config you authored above. Review and export the payload in Step 4.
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
