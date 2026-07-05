<script lang="ts">
	import { formatLogDate, formatLogResource, renderMeta, type LogEntry } from './log-formatting';

	const props = $props<{
		log: LogEntry;
		expanded: boolean;
		onToggleMeta: (id: string) => void;
		onOpenDetails: (log: LogEntry) => void;
	}>();

	const log = $derived(props.log);
	const expanded = $derived(props.expanded);
	const onToggleMeta = $derived(props.onToggleMeta);
	const onOpenDetails = $derived(props.onOpenDetails);
	const metaSummary = $derived(renderMeta(log.meta, log.action));
	const hasEditDetails = $derived(
		log.action === 'edit_match' &&
			Array.isArray((log.meta as Record<string, unknown> | undefined)?.details)
	);

	function inspectMeta() {
		if (hasEditDetails) {
			onOpenDetails(log);
			return;
		}
		onToggleMeta(log._id);
	}
</script>

<tr class="text-xs text-slate-200">
	<td class="max-w-0 px-4 py-3 align-top">
		<span class="block truncate">{formatLogDate(log.createdAt)}</span>
	</td>
	<td class="max-w-0 px-4 py-3 align-top font-semibold text-slate-100">
		<span class="block truncate">{log.action}</span>
	</td>
	<td class="max-w-0 px-4 py-3 align-top">
		<span class="block truncate">{log.actorName ?? log.actorId}</span>
	</td>
	<td class="max-w-0 px-4 py-3 align-top">
		<span class="block truncate">{formatLogResource(log)}</span>
	</td>
	<td class="px-4 py-3 align-top text-slate-400">
		<div class="flex min-w-0 items-center gap-2">
			<span class="truncate">{metaSummary}</span>
			<button
				type="button"
				class="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-700/70 bg-slate-900/70 text-[10px] text-slate-200 hover:border-slate-500"
				title={hasEditDetails ? 'View edit changes' : 'View full metadata'}
				aria-label={hasEditDetails
					? `View edit changes for ${formatLogResource(log)}`
					: `Toggle metadata for ${log.action}`}
				aria-expanded={hasEditDetails ? undefined : expanded}
				onclick={inspectMeta}
			>
				<svg
					viewBox="0 0 24 24"
					class="h-3 w-3"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"></path>
					<path d="M14 2v6h6"></path>
				</svg>
			</button>
		</div>
	</td>
</tr>

{#if expanded}
	<tr>
		<td colspan="5" class="px-4 pb-3 text-xs text-slate-200">
			<div class="rounded border border-slate-800/80 bg-slate-900/70 p-3 leading-snug">
				{metaSummary}
			</div>
		</td>
	</tr>
{/if}
