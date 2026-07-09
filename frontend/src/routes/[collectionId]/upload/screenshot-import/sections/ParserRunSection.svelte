<!-- src/routes/dev/screenshot-import/sections/ParserRunSection.svelte -->
<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import Panel from '$lib/components/system/Panel.svelte';

	type ParserJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';
	type ParserJobState = {
		jobId: string;
		status: ParserJobStatus;
		queuePosition: number | null;
		error?: string | null;
		createdAt?: string;
	} | null;

	const p = $props<{
		parserRunning: boolean;
		parserError: string | null;
		parserJob?: ParserJobState;
	}>();

	const parserRunning = $derived(p.parserRunning);
	const parserError = $derived(p.parserError);
	const parserJob = $derived(p.parserJob ?? null);
	const canQueueParser = $derived(
		!parserRunning &&
			(!parserJob || parserJob.status === 'failed' || parserJob.status === 'canceled')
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
			return parserJob.queuePosition ? `Queued #${parserJob.queuePosition}` : 'Queued';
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
		<p class="text-sm text-zinc-400">
			Parser jobs continue processing in the background. Start another game only after this job is
			reviewed or cleared.
		</p>
		{#if canQueueParser || parserRunning}
			<button type="button" class="ui-button" disabled={parserRunning} onclick={runParser}>
				{parserRunning ? 'Queueing...' : parserJob ? 'Retry parser job' : 'Queue parser job'}
			</button>
		{/if}
	</div>

	{#if parserRunning || parserJob?.status === 'queued' || parserJob?.status === 'running'}
		<div class="space-y-2">
			<div class="relative h-2 overflow-hidden rounded-full bg-zinc-900">
				<div class="progress-bar"></div>
			</div>
			<p class="text-xs text-zinc-500">
				{parserRunning ? 'Uploading screenshots...' : (statusLabel() ?? 'Processing...')}
			</p>
		</div>
	{/if}

	{#if parserJob}
		<div
			class="rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4"
		>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<p class="text-xs font-semibold text-[var(--text-subtle)] uppercase">Parser job</p>
					<p class="font-mono text-xs text-[var(--text-muted)]">{parserJob.jobId}</p>
					<p class="mt-1 text-sm font-semibold text-[var(--text-default)]">
						{statusLabel()}
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<button type="button" class="ui-button ui-button--ghost" onclick={submitAnother}>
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
				<p class="mt-3 text-sm text-rose-300">{parserJob.error}</p>
			{/if}
		</div>
	{/if}

	{#if parserError}
		<p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
			{parserError}
		</p>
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
