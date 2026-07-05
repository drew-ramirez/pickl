<script lang="ts">
	import { onMount } from 'svelte';
	import EditChangesModal from './_components/EditChangesModal.svelte';
	import LogTable from './_components/LogTable.svelte';
	import type { LogEntry } from './_components/log-formatting';

	const { data } = $props<{ data: { collectionId: string } }>();

	let logs = $state<LogEntry[]>([]);
	let nextCursor = $state<string | null>(null);
	let loading = $state(false);
	let errorMessage = $state<string | null>(null);
	let expandedMetaId = $state<string | null>(null);
	let modalLog = $state<LogEntry | null>(null);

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

	function toggleMeta(id: string) {
		expandedMetaId = expandedMetaId === id ? null : id;
	}

	function openDetails(log: LogEntry) {
		modalLog = log;
	}

	onMount(() => {
		void fetchLogs();
	});
</script>

<section class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8">
	<div>
		<p class="text-xs font-semibold tracking-[0.35em] text-slate-500 uppercase">Admin</p>
		<h1 class="text-2xl font-semibold text-slate-50">Logs</h1>
		<p class="text-sm text-slate-400">Action history for admin-only operations.</p>
	</div>

	{#if errorMessage}
		<p class="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
			{errorMessage}
		</p>
	{/if}

	<LogTable
		{logs}
		{loading}
		{expandedMetaId}
		onToggleMeta={toggleMeta}
		onOpenDetails={openDetails}
	/>

	{#if nextCursor}
		<div class="flex justify-center">
			<button
				type="button"
				class="rounded-md border border-slate-700 bg-slate-900/80 px-4 py-2 text-sm font-semibold text-slate-100 hover:border-slate-500 disabled:opacity-60"
				onclick={() => fetchLogs(nextCursor)}
				disabled={loading}
			>
				Load More
			</button>
		</div>
	{/if}
</section>

<EditChangesModal
	log={modalLog}
	onClose={() => {
		modalLog = null;
	}}
/>
