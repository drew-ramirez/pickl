<!-- src/routes/dev/screenshot-import/sections/ParserRunSection.svelte -->
<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import { isJsonObject } from '../types';
  import type { JsonObject } from '../types';
  import type { ParserJobState } from '../parser-jobs-client';

  type VisualReview = {
    location: string;
    score: string;
    margin: string;
    candidates: string[];
  };

  const extractVisualReviews = (
    diagnostics: JsonObject | null | undefined,
  ): VisualReview[] => {
    if (!diagnostics || !Array.isArray(diagnostics.pages)) return [];
    const scoreboard = diagnostics.pages.find(
      (page) => isJsonObject(page) && page.page === 'scoreboard',
    );
    if (!isJsonObject(scoreboard) || !isJsonObject(scoreboard.observations)) {
      return [];
    }
    const visual = scoreboard.observations.visual_recognition;
    if (!isJsonObject(visual) || !Array.isArray(visual.matches)) return [];
    return visual.matches
      .filter(isJsonObject)
      .filter(
        (match): match is JsonObject & { status: string } =>
          match.status === 'review',
      )
      .map((match) => {
        const candidates = Array.isArray(match.candidates)
          ? match.candidates
              .filter(isJsonObject)
              .slice(0, 3)
              .map((candidate) => {
                const name = String(candidate.display_name ?? 'Unknown');
                const score = Number(candidate.score);
                return `${name} (${Number.isFinite(score) ? score.toFixed(3) : '?'})`;
              })
          : [];
        const panel = typeof match.panel === 'string' ? match.panel : null;
        const slot =
          typeof match.slot === 'number' ? ` slot ${match.slot + 1}` : '';
        const row =
          typeof match.row === 'number' ? ` row ${match.row + 1}` : '';
        return {
          location: `${panel ?? 'player'}${panel ? slot : row}`,
          score: Number(match.score).toFixed(3),
          margin: Number(match.margin).toFixed(3),
          candidates,
        };
      });
  };

  const p = $props<{
    parserRunning: boolean;
    parserError: string | null;
    parserJob?: ParserJobState | null;
  }>();

  const parserRunning = $derived(p.parserRunning);
  const parserError = $derived(p.parserError);
  const parserJob = $derived(p.parserJob ?? null);
  const visualReviews = $derived(extractVisualReviews(parserJob?.diagnostics));
  const canQueueParser = $derived(
    !parserRunning &&
      (!parserJob ||
        parserJob.status === 'failed' ||
        parserJob.status === 'canceled'),
  );

  const dispatch = createEventDispatcher<{
    run: void;
    submitAnother: void;
    reviewJob: void;
  }>();

  const runParser = () => dispatch('run');
  const submitAnother = () => dispatch('submitAnother');
  const reviewJob = () => dispatch('reviewJob');

  function statusLabel() {
    if (!parserJob) return null;
    if (parserJob.status === 'queued') {
      return parserJob.queuePosition
        ? `Queued #${parserJob.queuePosition}`
        : 'Queued';
    }
    if (parserJob.status === 'running') return 'Running';
    if (parserJob.status === 'succeeded') return 'Ready to review';
    if (parserJob.status === 'failed') return 'Failed';
    return 'Canceled';
  }
</script>

<Panel
  title="Run screenshot parser"
  description="Queue the configured screenshots once, then review the parser result in Step 4."
  bodyClass="space-y-4"
>
  <div class="flex flex-wrap items-center justify-between gap-4">
    <p class="text-sm text-[var(--text-muted)]">
      Parser jobs continue processing in the background. Start another game only
      after this job is reviewed or cleared.
    </p>
    {#if canQueueParser || parserRunning}
      <button
        type="button"
        class="ui-button"
        disabled={parserRunning}
        onclick={runParser}
      >
        {parserRunning
          ? 'Queueing...'
          : parserJob
            ? 'Retry parser job'
            : 'Queue parser job'}
      </button>
    {/if}
  </div>

  {#if parserRunning || parserJob?.status === 'queued' || parserJob?.status === 'running'}
    <div class="space-y-2">
      <div
        class="relative h-2 overflow-hidden rounded-full bg-[var(--surface-control)]"
      >
        <div class="progress-bar"></div>
      </div>
      <p class="text-xs text-[var(--text-subtle)]">
        {parserRunning
          ? 'Uploading screenshots...'
          : (statusLabel() ?? 'Processing...')}
      </p>
    </div>
  {/if}

  {#if parserJob}
    <div
      class="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-semibold text-[var(--text-subtle)] uppercase">
            Parser job
          </p>
          <p class="font-mono text-xs text-[var(--text-muted)]">
            {parserJob.jobId}
          </p>
          <p class="mt-1 text-sm font-semibold text-[var(--text-default)]">
            {statusLabel()}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="ui-button ui-button--ghost"
            onclick={submitAnother}
          >
            Submit another game
          </button>
          <button
            type="button"
            class="ui-button"
            disabled={parserJob.status !== 'succeeded'}
            onclick={reviewJob}
          >
            Review result
          </button>
        </div>
      </div>
      {#if parserJob.status === 'failed' && parserJob.error}
        <Notice tone="danger" role="alert" class="mt-3 text-sm">
          {parserJob.error}
        </Notice>
      {/if}
      {#if visualReviews.length}
        <Notice tone="warning" role="status" class="mt-3 text-sm">
          {visualReviews.length} champion or ban slot{visualReviews.length === 1
            ? ''
            : 's'}
          need review. Correct the blank assignment before saving.
        </Notice>
        <div
          class="mt-3 overflow-x-auto rounded border border-[var(--border-default)]"
        >
          <table class="w-full text-left text-xs">
            <thead class="text-[var(--text-subtle)]">
              <tr>
                <th class="px-3 py-2">Slot</th>
                <th class="px-3 py-2">Score</th>
                <th class="px-3 py-2">Margin</th>
                <th class="px-3 py-2">Top candidates</th>
              </tr>
            </thead>
            <tbody>
              {#each visualReviews as review}
                <tr class="border-t border-[var(--border-default)]">
                  <td class="px-3 py-2 font-medium">{review.location}</td>
                  <td class="px-3 py-2">{review.score}</td>
                  <td class="px-3 py-2">{review.margin}</td>
                  <td class="px-3 py-2"
                    >{review.candidates.join(', ') || '—'}</td
                  >
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  {/if}

  {#if parserError}
    <Notice tone="danger" role="alert" class="text-xs">{parserError}</Notice>
  {/if}
</Panel>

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
    background: linear-gradient(
      90deg,
      rgba(236, 72, 153, 0) 0%,
      rgba(236, 72, 153, 0.8) 50%,
      rgba(236, 72, 153, 0) 100%
    );
    animation: parser-progress 1.2s ease-in-out infinite;
  }
</style>
