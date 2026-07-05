<script lang="ts">
	import ModalShell from '$lib/components/system/ModalShell.svelte';
	import type { ScreenshotEntry } from '../../../types';

	const props = $props<{
		entry: ScreenshotEntry | null;
		onClose: () => void;
	}>();

	const entry = $derived(props.entry);
	const onClose = $derived(props.onClose);
</script>

<ModalShell open={Boolean(entry)} title="Screenshot preview" {onClose} class="max-w-5xl">
	{#if entry}
		<div class="space-y-2">
			<img
				src={entry.previewUrl}
				alt={entry.name}
				class="max-h-[75vh] w-full rounded-lg border border-zinc-800 object-contain"
			/>
			<p class="truncate text-center text-sm text-zinc-300">{entry.name}</p>
		</div>
	{/if}
</ModalShell>
