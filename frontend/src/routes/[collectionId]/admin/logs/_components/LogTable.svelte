<script lang="ts">
	import LogRow from './LogRow.svelte';
	import type { LogEntry } from './log-formatting';

	const props = $props<{
		logs: LogEntry[];
		loading: boolean;
		expandedMetaId: string | null;
		onToggleMeta: (id: string) => void;
		onOpenDetails: (log: LogEntry) => void;
	}>();

	const logs = $derived(props.logs ?? []);
	const loading = $derived(props.loading);
	const expandedMetaId = $derived(props.expandedMetaId);
	const onToggleMeta = $derived(props.onToggleMeta);
	const onOpenDetails = $derived(props.onOpenDetails);
</script>

<div
	class="overflow-hidden rounded-xl border border-slate-800/70 bg-slate-950/70 shadow-lg shadow-slate-950/40"
>
	<div class="overflow-x-auto">
		<table class="min-w-full table-fixed divide-y divide-slate-800/80 text-left">
			<thead class="bg-slate-900/60 text-xs font-semibold tracking-wide text-slate-400 uppercase">
				<tr>
					<th scope="col" class="w-[18%] px-4 py-2">Time</th>
					<th scope="col" class="w-[18%] px-4 py-2">Action</th>
					<th scope="col" class="w-[18%] px-4 py-2">Actor</th>
					<th scope="col" class="w-[18%] px-4 py-2">Resource</th>
					<th scope="col" class="w-[28%] px-4 py-2">Meta</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-slate-900/80">
				{#if logs.length === 0}
					<tr>
						<td colspan="5" class="px-4 py-6 text-sm text-slate-400">
							{loading ? 'Loading logs...' : 'No logs found.'}
						</td>
					</tr>
				{:else}
					{#each logs as log (log._id)}
						<LogRow {log} expanded={expandedMetaId === log._id} {onToggleMeta} {onOpenDetails} />
					{/each}
				{/if}
			</tbody>
		</table>
	</div>
</div>
