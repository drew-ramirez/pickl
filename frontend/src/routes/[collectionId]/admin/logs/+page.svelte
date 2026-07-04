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
	let expandedMetaId = $state<string | null>(null);
	let modalLog: LogEntry | null = $state(null);

	const groupDetailsByName = (
		details: unknown
	): Array<{ name: string; items: Array<string | { field: string; before: any; after: any }> }> => {
		if (!Array.isArray(details)) return [];

		// Structured format: [{ name, changes: [{field, before, after}]}]
		if (
			details.length &&
			typeof details[0] === 'object' &&
			details[0] !== null &&
			'name' in (details[0] as any)
		) {
			return (details as any[]).map((entry) => ({
				name: String((entry as any).name ?? ''),
				items: Array.isArray((entry as any).changes) ? (entry as any).changes : []
			}));
		}

		// Fallback: legacy flat strings
		const map = new Map<string, string[]>();
		for (const entry of details) {
			if (typeof entry !== 'string' || !entry.trim()) continue;
			const parts = entry.split(' ');
			if (parts.length < 2) {
				map.set(entry, []);
				continue;
			}
			const name = `${parts[0]} ${parts[1]}`;
			const rest = parts.slice(2).join(' ');
			if (!map.has(name)) map.set(name, []);
			if (rest.trim().length) map.get(name)?.push(rest.trim());
		}
		return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
	};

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

	const renderMeta = (meta: Record<string, unknown> | undefined, action?: string) => {
		if (!meta) return '—';
		if (typeof meta.summary === 'string' && meta.summary.trim().length) return meta.summary;

		const parts: string[] = [];

		if (action === 'upload_screenshot' || action === 'create_match' || action === 'edit_match') {
			if (meta.slug) parts.push(`slug:${String(meta.slug)}`);
			if (Array.isArray(meta.teams) && meta.teams.length) {
				parts.push(`teams: ${(meta.teams as string[]).join(' vs ')}`);
			}
			if (typeof meta.date === 'string') parts.push(`date: ${meta.date}`);
			if (meta.source) parts.push(`source: ${String(meta.source)}`);
		} else if (action === 'start_tournament') {
			if (meta.name) parts.push(`"${String(meta.name)}"`);
			if (typeof meta.stageCount === 'number') parts.push(`stages:${meta.stageCount}`);
			if (typeof meta.teamCount === 'number') parts.push(`teams:${meta.teamCount}`);
		} else if (
			action === 'update_bracket' ||
			action === 'start_bracket' ||
			action === 'swap_seed'
		) {
			if (meta.tournamentId) parts.push(`tournament:${String(meta.tournamentId)}`);
			if (meta.stageId) parts.push(`stage:${String(meta.stageId)}`);
			if (typeof meta.matchCount === 'number') parts.push(`matches:${meta.matchCount}`);
			if (meta.fromSeed && meta.toSeed) {
				parts.push(`swap ${String(meta.fromSeed)}↔${String(meta.toSeed)}`);
			}
		}

		if (typeof meta.modifiedCount === 'number') parts.push(`modified:${meta.modifiedCount}`);
		if (typeof meta.matchedCount === 'number') parts.push(`matched:${meta.matchedCount}`);
		if (Array.isArray(meta.collectionIds) && meta.collectionIds.length) {
			parts.push(`collections:${meta.collectionIds.join(',')}`);
		}
		if (typeof meta.collectionId === 'string' && meta.collectionId.length) {
			parts.push(`collection:${meta.collectionId}`);
		}

		return parts.length ? parts.join(' · ') : '—';
	};
</script>

<section class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8">
	<div>
		<p class="text-xs font-semibold tracking-[0.35em] text-slate-500 uppercase">Admin</p>
		<h1 class="text-2xl font-semibold text-slate-50">Logs</h1>
		<p class="text-sm text-slate-400">Action history for admin-only operations.</p>
	</div>

	<div
		class="overflow-hidden rounded-xl border border-slate-800/70 bg-slate-950/70 shadow-lg shadow-slate-950/40"
	>
		<div
			class="grid grid-cols-5 gap-2 border-b border-slate-800/60 bg-slate-900/60 px-4 py-2 text-xs font-semibold tracking-wide text-slate-400 uppercase"
		>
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
						<span class="truncate"
							>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</span
						>
						<span class="truncate font-semibold text-slate-100">{log.action}</span>
						<span class="truncate">{log.actorName ?? log.actorId}</span>
						<span class="truncate">
							{log.resourceId ?? log.resourceType ?? '—'}
						</span>
						<span class="flex items-center gap-2 text-slate-400">
							<span class="truncate">{renderMeta(log.meta as any, log.action)}</span>
							<button
								type="button"
								class="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-700/70 bg-slate-900/70 text-[10px] text-slate-200 hover:border-slate-500"
								title="View full meta"
								onclick={() => {
									if (log.action === 'edit_match' && (log.meta as any)?.details) {
										modalLog = log;
									} else {
										expandedMetaId = expandedMetaId === log._id ? null : log._id;
									}
								}}
							>
								<svg
									viewBox="0 0 24 24"
									class="h-3 w-3"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"></path>
									<path d="M14 2v6h6"></path>
								</svg>
							</button>
						</span>
					</div>
					{#if expandedMetaId === log._id}
						<div class="col-span-5 px-4 pb-3 text-xs text-slate-200">
							<div class="rounded border border-slate-800/80 bg-slate-900/70 p-3 leading-snug">
								{renderMeta(log.meta as any, log.action)}
							</div>
						</div>
					{/if}
				{/each}
			{/if}
		</div>
	</div>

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

{#if modalLog}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
		<div class="w-full max-w-3xl rounded-xl border border-slate-800 bg-slate-950 p-6 shadow-2xl">
			<div class="mb-4 flex items-center justify-between">
				<div>
					<p class="text-xs tracking-[0.3em] text-slate-500 uppercase">Edit Changes</p>
					<p class="text-lg font-semibold text-slate-50">
						{modalLog.resourceId ?? modalLog.resourceType ?? 'Match'}
					</p>
					<p class="text-xs text-slate-400">
						{modalLog.createdAt ? new Date(modalLog.createdAt).toLocaleString() : ''}
					</p>
				</div>
				<button
					type="button"
					class="rounded-md border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-200 hover:border-slate-500"
					onclick={() => (modalLog = null)}
				>
					Close
				</button>
			</div>
			{#if (modalLog.meta as any)?.details?.length}
				<div
					class="max-h-[60vh] overflow-y-auto rounded-md border border-slate-800/70 bg-slate-900/60 p-4"
				>
					<ul class="space-y-3 text-sm text-slate-100">
						{#each groupDetailsByName((modalLog.meta as any).details) as group}
							<li class="rounded border border-slate-800/60 bg-slate-900/60 px-3 py-2">
								<div class="font-semibold text-slate-50">{group.name}</div>
								{#if group.items.length}
									<ul class="mt-1 space-y-1 pl-3 text-slate-200">
										{#each group.items as item}
											{#if typeof item === 'string'}
												<li class="leading-tight">{item}</li>
											{:else}
												<li class="leading-tight">
													{item.field}: {item.before}→{item.after}
												</li>
											{/if}
										{/each}
									</ul>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<p class="text-sm text-slate-400">No detailed changes available.</p>
			{/if}
		</div>
	</div>
{/if}
