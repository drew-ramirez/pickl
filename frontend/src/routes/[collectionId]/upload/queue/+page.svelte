<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';

	type ParserJob = PageData['jobs'][number];

	const props = $props<{ data: PageData }>();
	let jobs = $state<ParserJob[]>(props.data.jobs);
	let loading = $state(false);
	let message = $state('');
	let error = $state('');

	const queueUrl = $derived(
		`/api/collections/${encodeURIComponent(props.data.collectionId)}/parse-jobs`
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
			const response = await fetch(`${queueUrl}?limit=25`);
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to load parser queue.');
			}
			jobs = body.data ?? [];
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to load parser queue.';
		} finally {
			loading = false;
		}
	}

	async function cancelJob(job: ParserJob) {
		if (job.status !== 'queued') return;
		message = '';
		error = '';
		try {
			const response = await fetch(`${queueUrl}/${encodeURIComponent(job.jobId)}/cancel`, {
				method: 'POST'
			});
			const body = await response.json();
			if (!response.ok) {
				throw new Error(body?.error ?? 'Failed to cancel parser job.');
			}
			message = 'Job canceled.';
			await refreshJobs();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to cancel parser job.';
		}
	}

	onMount(() => {
		const timer = window.setInterval(() => {
			if (jobs.some((job) => job.status === 'queued' || job.status === 'running')) {
				void refreshJobs();
			}
		}, 5000);
		return () => window.clearInterval(timer);
	});
</script>

<section class="space-y-5">
	<header class="section-header flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase">Upload</p>
			<h1 class="text-2xl font-semibold text-[var(--text-default)]">Parser Queue</h1>
			<p class="text-sm text-[var(--text-muted)]">
				Track screenshot parser jobs submitted for this collection.
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<a
				class="ui-button ui-button--ghost"
				href={`/${props.data.collectionId}/upload/screenshot-import`}
			>
				Submit game
			</a>
			<button type="button" class="ui-button" onclick={refreshJobs} disabled={loading}>
				{loading ? 'Refreshing...' : 'Refresh'}
			</button>
		</div>
	</header>

	{#if error}
		<p
			class="rounded-[8px] border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-200"
		>
			{error}
		</p>
	{:else if message}
		<p
			class="rounded-[8px] border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200"
		>
			{message}
		</p>
	{/if}

	<div class="overflow-hidden rounded-[8px] border border-[var(--border-default)]">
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
			<tbody class="divide-y divide-[var(--border-default)] bg-[var(--surface-panel)]">
				{#each jobs as job (job.jobId)}
					<tr>
						<td class="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{job.jobId}</td>
						<td class="px-4 py-3">
							<span class={`font-semibold ${statusClass(job.status)}`}>{job.status}</span>
							{#if job.queuePosition}
								<span class="ml-2 text-xs text-[var(--text-subtle)]">#{job.queuePosition}</span>
							{/if}
							{#if job.error}
								<div class="mt-1 text-xs text-rose-300">{job.error}</div>
							{/if}
						</td>
						<td class="px-4 py-3 text-[var(--text-muted)]">
							{new Date(job.createdAt).toLocaleString()}
						</td>
						<td class="px-4 py-3 text-[var(--text-muted)]">{job.files.length}</td>
						<td class="px-4 py-3">
							<div class="flex flex-wrap items-center gap-2">
								{#if job.status === 'succeeded'}
									<a
										class="ui-button min-h-8 px-3 py-1.5 text-xs"
										href={`/${props.data.collectionId}/upload/screenshot-import?jobId=${job.jobId}`}
									>
										Review
									</a>
								{/if}
								<button
									type="button"
									class="ui-button ui-button--ghost min-h-8 px-3 py-1.5 text-xs"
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
						<td colspan="5" class="px-4 py-8 text-center text-[var(--text-muted)]">
							No parser jobs yet.
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>
