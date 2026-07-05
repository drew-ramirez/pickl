<script lang="ts">
	import ModalShell from '$lib/components/system/ModalShell.svelte';
	import {
		formatLogDate,
		formatLogResource,
		groupDetailsByName,
		type LogEntry
	} from './log-formatting';

	const props = $props<{
		log: LogEntry | null;
		onClose: () => void;
	}>();

	const log = $derived(props.log);
	const onClose = $derived(props.onClose);
	const detailGroups = $derived(groupDetailsByName(log?.meta?.details));
</script>

<ModalShell
	open={Boolean(log)}
	title="Edit Changes"
	description={log ? `${formatLogResource(log)} | ${formatLogDate(log.createdAt)}` : null}
	{onClose}
	class="max-w-3xl"
>
	{#if detailGroups.length}
		<div
			class="scrollbar-theme max-h-[60vh] overflow-y-auto rounded-md border border-slate-800/70 bg-slate-900/60 p-4"
		>
			<ul class="space-y-3 text-sm text-slate-100">
				{#each detailGroups as group}
					<li class="rounded border border-slate-800/60 bg-slate-900/60 px-3 py-2">
						<div class="font-semibold text-slate-50">{group.name}</div>
						{#if group.items.length}
							<ul class="mt-1 space-y-1 pl-3 text-slate-200">
								{#each group.items as item}
									{#if typeof item === 'string'}
										<li class="leading-tight">{item}</li>
									{:else}
										<li class="leading-tight">
											{item.field}: {String(item.before)}-&gt;{String(item.after)}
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
</ModalShell>
