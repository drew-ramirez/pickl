<script lang="ts">
  import { onMount } from 'svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import type { PageData } from './$types';

  type ParserJob = PageData['jobs'][number];
  type PendingMatch = PageData['pendingMatches'][number];

  const props = $props<{ data: PageData }>();
  let jobs = $state<ParserJob[]>(props.data.jobs);
  let pendingMatches = $state<PendingMatch[]>(props.data.pendingMatches);
  let loading = $state(false);
  let message = $state('');
  let error = $state('');

  const queueUrl = $derived(
    `/api/collections/${encodeURIComponent(props.data.collectionId)}/parse-jobs`,
  );
  const pendingUrl = $derived(
    `/api/collections/${encodeURIComponent(props.data.collectionId)}/pending-matches`,
  );

  const statusClass = (status: ParserJob['status']) => {
    if (status === 'succeeded') return 'text-emerald-300';
    if (status === 'failed') return 'text-rose-300';
    if (status === 'running') return 'text-sky-300';
    if (status === 'canceled') return 'text-zinc-500';
    return 'text-amber-300';
  };

  async function refreshJobs() {
    loading = true;
    error = '';
    try {
      const [jobsResponse, pendingResponse] = await Promise.all([
        fetch(`${queueUrl}?limit=25`),
        fetch(pendingUrl),
      ]);
      const [jobsBody, pendingBody] = await Promise.all([
        jobsResponse.json(),
        pendingResponse.json(),
      ]);
      if (!jobsResponse.ok || !pendingResponse.ok) {
        throw new Error(
          jobsBody?.error ??
            pendingBody?.error ??
            'Failed to load upload queue.',
        );
      }
      jobs = jobsBody.data ?? [];
      pendingMatches = pendingBody.data ?? [];
    } catch (err) {
      error =
        err instanceof Error ? err.message : 'Failed to load parser queue.';
    } finally {
      loading = false;
    }
  }

  async function dismissPending(pending: PendingMatch) {
    message = '';
    error = '';
    try {
      const response = await fetch(
        `${pendingUrl}/${encodeURIComponent(pending.pendingMatchId)}/dismiss`,
        { method: 'POST' },
      );
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? 'Failed to dismiss pending match.');
      }
      message = 'Pending match dismissed.';
      await refreshJobs();
    } catch (err) {
      error =
        err instanceof Error ? err.message : 'Failed to dismiss pending match.';
    }
  }

  const pendingStatus = (status: PendingMatch['status']) => {
    if (status === 'processing') return 'Processing screenshots';
    if (status === 'ready_for_review') return 'Ready for review';
    return 'Awaiting screenshots';
  };

  async function cancelJob(job: ParserJob) {
    if (job.status !== 'queued') return;
    message = '';
    error = '';
    try {
      const response = await fetch(
        `${queueUrl}/${encodeURIComponent(job.jobId)}/cancel`,
        {
          method: 'POST',
        },
      );
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? 'Failed to cancel parser job.');
      }
      message = 'Job canceled.';
      await refreshJobs();
    } catch (err) {
      error =
        err instanceof Error ? err.message : 'Failed to cancel parser job.';
    }
  }

  onMount(() => {
    const timer = window.setInterval(() => {
      if (
        jobs.some(
          (job) => job.status === 'queued' || job.status === 'running',
        ) ||
        pendingMatches.some((pending) => pending.status === 'processing')
      ) {
        void refreshJobs();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  });
</script>

<section class="space-y-5">
  <header class="section-header flex flex-wrap items-end justify-between gap-4">
    <div>
      <p
        class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase"
      >
        Upload
      </p>
      <h1 class="text-2xl font-semibold text-[var(--text-default)]">
        Parser Queue
      </h1>
      <p class="text-sm text-[var(--text-muted)]">
        Track screenshot parser jobs submitted for this collection.
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <a
        class="ui-button ui-button--ghost"
        href={`/${props.data.collectionId}/upload/bulk-review`}
      >
        Review analyzed games
      </a>
      <a
        class="ui-button ui-button--ghost"
        href={`/${props.data.collectionId}/upload/screenshot-import`}
      >
        Submit game
      </a>
      <button
        type="button"
        class="ui-button"
        onclick={refreshJobs}
        disabled={loading}
      >
        {loading ? 'Refreshing...' : 'Refresh'}
      </button>
    </div>
  </header>

  {#if error}
    <Notice tone="danger" role="alert">{error}</Notice>
  {:else if message}
    <Notice tone="success" role="status">{message}</Notice>
  {/if}

  <section class="grid gap-3" aria-labelledby="awaiting-screenshots-heading">
    <div>
      <h2
        id="awaiting-screenshots-heading"
        class="text-lg font-semibold text-[var(--text-default)]"
      >
        Awaiting Screenshots
      </h2>
      <p class="text-sm text-[var(--text-muted)]">
        In-house rosters saved before game screenshots are available.
      </p>
    </div>
    <div
      class="overflow-hidden rounded-[8px] border border-[var(--border-default)]"
    >
      <table class="min-w-full divide-y divide-[var(--border-default)] text-sm">
        <thead
          class="bg-[var(--surface-panel-muted)] text-left text-xs text-[var(--text-subtle)] uppercase"
        >
          <tr>
            <th class="px-4 py-3 font-semibold">Match</th>
            <th class="px-4 py-3 font-semibold">Status</th>
            <th class="px-4 py-3 font-semibold">Created</th>
            <th class="px-4 py-3 font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody
          class="divide-y divide-[var(--border-default)] bg-[var(--surface-panel)]"
        >
          {#each pendingMatches as pending (pending.pendingMatchId)}
            <tr>
              <td class="px-4 py-3 text-[var(--text-default)]">
                {pending.teams[0]?.name ?? 'Blue Side'} vs
                {pending.teams[1]?.name ?? 'Red Side'}
              </td>
              <td class="px-4 py-3 text-[var(--text-muted)]">
                {pendingStatus(pending.status)}
              </td>
              <td class="px-4 py-3 text-[var(--text-muted)]">
                {new Date(pending.createdAt).toLocaleString()}
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-wrap gap-2">
                  {#if pending.status === 'awaiting_screenshots'}
                    <a
                      class="ui-button ui-button--sm"
                      href={`/${props.data.collectionId}/upload/screenshot-import?pendingMatchId=${encodeURIComponent(pending.pendingMatchId)}`}
                    >
                      Add Screenshots
                    </a>
                  {:else if pending.status === 'ready_for_review' && pending.parserJobId}
                    <a
                      class="ui-button ui-button--sm"
                      href={`/${props.data.collectionId}/upload/screenshot-import?pendingMatchId=${encodeURIComponent(pending.pendingMatchId)}&jobId=${encodeURIComponent(pending.parserJobId)}`}
                    >
                      Review
                    </a>
                  {:else if pending.parserJobId}
                    <span class="text-xs text-[var(--text-subtle)]">
                      Job {pending.parserJobId}
                    </span>
                  {/if}
                  {#if pending.status !== 'processing'}
                    <button
                      type="button"
                      class="ui-button ui-button--ghost ui-button--sm"
                      onclick={() => dismissPending(pending)}
                    >
                      Dismiss
                    </button>
                  {/if}
                </div>
              </td>
            </tr>
          {:else}
            <tr>
              <td
                colspan="4"
                class="px-4 py-7 text-center text-[var(--text-muted)]"
              >
                No matches are waiting for screenshots.
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <div
    class="overflow-hidden rounded-[8px] border border-[var(--border-default)]"
  >
    <table class="min-w-full divide-y divide-[var(--border-default)] text-sm">
      <thead
        class="bg-[var(--surface-panel-muted)] text-left text-xs text-[var(--text-subtle)] uppercase"
      >
        <tr>
          <th class="px-4 py-3 font-semibold">Job</th>
          <th class="px-4 py-3 font-semibold">Status</th>
          <th class="px-4 py-3 font-semibold">Submitted</th>
          <th class="px-4 py-3 font-semibold">Files</th>
          <th class="px-4 py-3 font-semibold">Actions</th>
        </tr>
      </thead>
      <tbody
        class="divide-y divide-[var(--border-default)] bg-[var(--surface-panel)]"
      >
        {#each jobs as job (job.jobId)}
          <tr>
            <td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]"
              >{job.jobId}</td
            >
            <td class="px-4 py-3">
              <span class={`font-semibold ${statusClass(job.status)}`}
                >{job.status}</span
              >
              {#if job.queuePosition}
                <span class="ml-2 text-xs text-[var(--text-subtle)]"
                  >#{job.queuePosition}</span
                >
              {/if}
              {#if job.error}
                <div class="mt-1 text-xs text-rose-300">{job.error}</div>
              {/if}
            </td>
            <td class="px-4 py-3 text-[var(--text-muted)]">
              {new Date(job.createdAt).toLocaleString()}
            </td>
            <td class="px-4 py-3 text-[var(--text-muted)]"
              >{job.files.length}</td
            >
            <td class="px-4 py-3">
              <div class="flex flex-wrap items-center gap-2">
                {#if job.status === 'succeeded'}
                  <a
                    class="ui-button ui-button--sm"
                    href={`/${props.data.collectionId}/upload/screenshot-import?jobId=${job.jobId}`}
                  >
                    Review
                  </a>
                {/if}
                <button
                  type="button"
                  class="ui-button ui-button--ghost ui-button--sm"
                  disabled={job.status !== 'queued'}
                  onclick={() => cancelJob(job)}
                >
                  Cancel
                </button>
              </div>
            </td>
          </tr>
        {:else}
          <tr>
            <td
              colspan="5"
              class="px-4 py-8 text-center text-[var(--text-muted)]"
            >
              No parser jobs yet.
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>
