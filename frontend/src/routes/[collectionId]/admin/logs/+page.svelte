<script lang="ts">
	import { onMount } from 'svelte';
	const { data } = $props();

	type LogEntry = {
		_id: string;
		action: string;
		actorId: string;
		actorName?: string | null;
		collectionId?: string | null;
		resourceType?: string | null;
		resourceId?: string | null;
		meta?: Record<string, unknown>;
		createdAt?: string;
	};

	let logs = $state<LogEntry[]>([]);
	let nextCursor = $state<string | null>(null);
	let loading = $state(false);
	let errorMessage = $state<string | null>(null);

	let filterAction = $state('all');
	let filterActor = $state('all');
	let filterResourceType = $state('all');

	let actionOptions = $state<string[]>([]);
	let actorOptions = $state<string[]>([]);
	let resourceTypeOptions = $state<string[]>([]);

	const fetchLogs = async (cursor?: string | null) => {
		loading = true;
		errorMessage = null;
		try {
			const params = new URLSearchParams();
			if (filterAction !== 'all') params.set('action', filterAction);
			if (filterActor !== 'all') params.set('actorId', filterActor);
			if (filterResourceType !== 'all') params.set('resourceType', filterResourceType);
			if (data.collectionId) params.set('collectionId', data.collectionId);
			if (cursor) params.set('cursor', cursor);
			params.set('limit', '50');
			if (!cursor) params.set('includeOptions', 'true');
			const res = await fetch(`/api/admin/logs?${params.toString()}`);
			const body = await res.json();
			if (!res.ok) {
				throw new Error(body?.error ?? 'Failed to load logs');
			}
			if (cursor) {
				logs = [...logs, ...(body?.data ?? [])];
			} else {
				logs = body?.data ?? [];
				if (body?.options) {
					actionOptions = ['all', ...(body.options.actions ?? [])];
					actorOptions = ['all', ...(body.options.actors ?? [])];
					resourceTypeOptions = ['all', ...(body.options.resourceTypes ?? [])];
				}
			}
			nextCursor = body?.nextCursor ?? null;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to load logs';
		} finally {
			loading = false;
		}
	};

	const resetAndLoad = () => {
		logs = [];
		nextCursor = null;
		void fetchLogs();
	};

	onMount(() => {
		void fetchLogs();
	});
</script>

<section class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8">
	<div>
		<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Admin</p>
		<h1 class="text-2xl font-semibold text-slate-50">Logs</h1>
		<p class="text-sm text-slate-400">Action history for admin-only operations.</p>
	</div>

	<div class="rounded-xl border border-slate-800/70 bg-slate-950/70 p-4 shadow-lg shadow-slate-950/40">
		<div class="grid gap-3 sm:grid-cols-3 lg:grid-cols-3">
			<label class="flex flex-col gap-1 text-xs text-slate-300">
				Action
				<select
					class="h-9 rounded-md border border-slate-800/70 bg-slate-900/70 px-3 text-sm text-slate-100 outline-none focus:border-pink-500/70"
					bind:value={filterAction}
				>
					{#each actionOptions as opt}
						<option value={opt}>{opt === 'all' ? 'All' : opt}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1 text-xs text-slate-300">
				Actor
				<select
					class="h-9 rounded-md border border-slate-800/70 bg-slate-900/70 px-3 text-sm text-slate-100 outline-none focus:border-pink-500/70"
					bind:value={filterActor}
				>
					{#each actorOptions as opt}
						<option value={opt}>{opt === 'all' ? 'All' : opt}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1 text-xs text-slate-300">
				Resource Type
				<select
					class="h-9 rounded-md border border-slate-800/70 bg-slate-900/70 px-3 text-sm text-slate-100 outline-none focus:border-pink-500/70"
					bind:value={filterResourceType}
				>
					{#each resourceTypeOptions as opt}
						<option value={opt}>{opt === 'all' ? 'All' : opt}</option>
					{/each}
				</select>
			</label>
		</div>
		<div class="mt-3 flex items-center gap-2">
			<button
				class="rounded-md bg-pink-600 px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
				onclick={resetAndLoad}
				disabled={loading}
				type="button"
			>
				Apply Filters
			</button>
			{#if loading}
				<span class="text-xs text-slate-400">Loading…</span>
			{/if}
			{#if errorMessage}
				<span class="text-xs text-rose-300">{errorMessage}</span>
			{/if}
		</div>
	</div>

	<div class="overflow-hidden rounded-xl border border-slate-800/70 bg-slate-950/70 shadow-lg shadow-slate-950/40">
		<div class="grid grid-cols-6 gap-2 border-b border-slate-800/60 bg-slate-900/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
			<span>Time</span>
			<span>Action</span>
			<span>Actor</span>
			<span>Resource</span>
			<span>Collection</span>
			<span>Meta</span>
		</div>
		<div class="divide-y divide-slate-900/80">
			{#if logs.length === 0 && !loading}
				<div class="px-4 py-6 text-sm text-slate-400">No logs found.</div>
			{:else}
				{#each logs as log}
					<div class="grid grid-cols-6 gap-2 px-4 py-3 text-xs text-slate-200">
						<span class="truncate">{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</span>
						<span class="truncate font-semibold text-pink-200">{log.action}</span>
						<span class="truncate">{log.actorName ?? log.actorId}</span>
						<span class="truncate">
							{#if log.resourceType || log.resourceId}
								{log.resourceType ?? '—'}{log.resourceId ? `:${log.resourceId}` : ''}
							{:else}
								—
							{/if}
						</span>
						<span class="truncate">{log.collectionId ?? '—'}</span>
						<span class="truncate text-slate-400">
							{#if log.meta}
								{#if log.meta.upsertedId}
									Upserted {log.meta.upsertedId}
								{:else if log.meta.modifiedCount}
									Modified {log.meta.modifiedCount}
								{:else}
									—
								{/if}
							{:else}
								—
							{/if}
						</span>
					</div>
				{/each}
			{/if}
		</div>
	</div>

	{#if nextCursor}
		<div class="flex justify-center">
			<button
				type="button"
				class="rounded-md border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-pink-500/60 hover:text-pink-100 disabled:opacity-60"
				onclick={() => fetchLogs(nextCursor)}
				disabled={loading}
			>
				Load More
			</button>
		</div>
	{/if}
</section>
