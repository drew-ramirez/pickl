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

	const fetchLogs = async (cursor?: string | null) => {
		loading = true;
		errorMessage = null;
		try {
			const params = new URLSearchParams();
			if (data.collectionId) params.set('collectionId', data.collectionId);
			if (cursor) params.set('cursor', cursor);
			params.set('limit', '50');
			const res = await fetch(`/api/admin/logs?${params.toString()}`);
			const body = await res.json();
			if (!res.ok) {
				throw new Error(body?.error ?? 'Failed to load logs');
			}
			if (cursor) {
				logs = [...logs, ...(body?.data ?? [])];
			} else {
				logs = body?.data ?? [];
			}
			nextCursor = body?.nextCursor ?? null;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : 'Failed to load logs';
		} finally {
			loading = false;
		}
	};

	onMount(() => {
		void fetchLogs();
	});

	const renderMeta = (meta: Record<string, unknown> | undefined) => {
		if (!meta) return '—';
		const parts: string[] = [];
		if (meta.upsertedId) parts.push(`Upserted ${String(meta.upsertedId)}`);
		if (typeof meta.modifiedCount === 'number') parts.push(`Modified ${meta.modifiedCount}`);
		if (typeof meta.matchedCount === 'number') parts.push(`Matched ${meta.matchedCount}`);
		if (Array.isArray(meta.collectionIds) && meta.collectionIds.length) {
			parts.push(`Collections: ${meta.collectionIds.join(',')}`);
		}
		if (meta.leagueId) parts.push(`League: ${String(meta.leagueId)}`);
		if (meta.slug) parts.push(`Slug: ${String(meta.slug)}`);
		if (meta.actionType) parts.push(`Action: ${String(meta.actionType)}`);
		if (meta.source) parts.push(`Source: ${String(meta.source)}`);
		return parts.length ? parts.join(' · ') : '—';
	};
</script>

<section class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8">
	<div>
		<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Admin</p>
		<h1 class="text-2xl font-semibold text-slate-50">Logs</h1>
		<p class="text-sm text-slate-400">Action history for admin-only operations.</p>
	</div>

	<div class="overflow-hidden rounded-xl border border-slate-800/70 bg-slate-950/70 shadow-lg shadow-slate-950/40">
		<div class="grid grid-cols-5 gap-2 border-b border-slate-800/60 bg-slate-900/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
			<span>Time</span>
			<span>Action</span>
			<span>Actor</span>
			<span>Resource</span>
			<span>Meta</span>
		</div>
		<div class="divide-y divide-slate-900/80">
			{#if logs.length === 0 && !loading}
				<div class="px-4 py-6 text-sm text-slate-400">No logs found.</div>
			{:else}
				{#each logs as log}
					<div class="grid grid-cols-5 gap-2 px-4 py-3 text-xs text-slate-200">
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
						<span class="truncate text-slate-400">{renderMeta(log.meta as any)}</span>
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
