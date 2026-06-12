<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { ScreenshotEntry } from '../types';
	import ModalShell from '$lib/components/system/ModalShell.svelte';
	import Panel from '$lib/components/system/Panel.svelte';

	const p = $props<{
		screenshots: Array<ScreenshotEntry | null>;
	}>();

	const screenshots = $derived(p.screenshots);

	const dispatch = createEventDispatcher<{
		setScreenshot: { index: number; entry: ScreenshotEntry };
		remove: { index: number };
		clearAll: void;
	}>();

	const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;
	const slotLabels = ['Scoreboard', 'Stat 1', 'Stat 2', 'Stat 3'];

	let dropTarget = $state<number | null>(null);
	let previewEntry = $state<ScreenshotEntry | null>(null);

	const setScreenshot = (index: number, entry: ScreenshotEntry) => {
		dispatch('setScreenshot', { index, entry });
	};

	const ingestFiles = (list: FileList | File[], startIndex: number) => {
		const rawFiles = Array.from(list ?? []).filter((file) => file.type.startsWith('image/'));
		if (!rawFiles.length) return;
		let slot = startIndex;
		rawFiles.slice(0, slotLabels.length - startIndex).forEach((file) => {
			const entry: ScreenshotEntry = {
				id: uuid(),
				name: file.name,
				size: file.size,
				previewUrl: URL.createObjectURL(file),
				file
			};
			setScreenshot(slot, entry);
			slot += 1;
		});
	};

	const handleSlotFileInput = (event: Event, index: number) => {
		const target = event.currentTarget as HTMLInputElement | null;
		if (!target?.files?.length) return;
		ingestFiles(target.files, index);
		target.value = '';
	};

	const handleSlotDragOver = (event: DragEvent, index: number) => {
		event.preventDefault();
		dropTarget = index;
	};

	const handleSlotDragLeave = (event: DragEvent, index: number) => {
		event.preventDefault();
		const related = event.relatedTarget as HTMLElement | null;
		const current = event.currentTarget as HTMLElement | null;
		if (!current) return;
		if (!related || !current.contains(related)) {
			dropTarget = dropTarget === index ? null : dropTarget;
		}
	};

	const handleSlotDrop = (event: DragEvent, index: number) => {
		event.preventDefault();
		dropTarget = null;
		const files = event.dataTransfer?.files;
		if (!files?.length) return;
		ingestFiles(files, index);
	};

	const remove = (index: number) => {
		dispatch('remove', { index });
	};

	const openPreview = (entry: ScreenshotEntry) => {
		previewEntry = entry;
	};

	const closePreview = () => {
		previewEntry = null;
	};

	const handleGlobalFileInput = (event: Event) => {
		const target = event.currentTarget as HTMLInputElement | null;
		if (!target?.files?.length) return;

		const nextEmpty = screenshots.findIndex((s: ScreenshotEntry | null) => !s);
		if (nextEmpty === -1) {
			target.value = '';
			return;
		}

		ingestFiles(target.files, nextEmpty);
		target.value = '';
	};

	const handleDropzoneKey = (event: KeyboardEvent) => {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
		}
	};

	const handleBackdropKey = (event: KeyboardEvent) => {
		if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			closePreview();
		}
	};

	// moved button -> need this
	const clearAll = () => {
		dispatch('clearAll');
	};
</script>

<svelte:window
	on:keydown={(event) => {
		if (previewEntry && event.key === 'Escape') {
			closePreview();
		}
	}}
/>

<Panel title="Upload screenshots" description="Upload scoreboard and stat screenshots for parsing.">
	<div class="space-y-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p class="text-sm text-zinc-400">PNG / JPG / etc.</p>
			<div class="flex items-center gap-2">
				<label class="ui-button">
					Browse files
					<input
						type="file"
						accept="image/*"
						multiple
						class="hidden"
						onchange={handleGlobalFileInput}
					/>
				</label>
				<button type="button" class="ui-button ui-button--ghost" onclick={clearAll}>
					Clear all
				</button>
			</div>
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			{#each slotLabels as label, index}
				<div class="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950/70">
					<div class="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
						<div>
							<p class="text-sm font-semibold text-zinc-100">{label}</p>
							<p class="text-xs text-zinc-400">Drop or browse a single image</p>
						</div>
						{#if screenshots[index]}
							<div class="flex items-center gap-2">
								<button
									type="button"
									class="rounded-full border border-zinc-700 bg-zinc-900 p-1 text-zinc-300 transition hover:border-zinc-500"
									aria-label={`Preview ${label}`}
									onclick={() => openPreview(screenshots[index] as ScreenshotEntry)}
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										class="h-4 w-4"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="1.8"
									>
										<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
										<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
									</svg>
								</button>
								<button
									type="button"
									class="text-xs text-rose-600 hover:text-rose-700"
									onclick={() => remove(index)}
								>
									Remove
								</button>
							</div>
						{/if}
					</div>

					<div
						class={`group relative mx-3 mb-3 flex h-[250px] items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-panel-muted)] transition ${
							dropTarget === index ? 'border-[var(--color-accent)] bg-[rgba(156,106,255,0.12)]' : ''
						}`}
						role="button"
						tabindex="0"
						aria-label={`Drop screenshot for ${label}`}
						ondragover={(event) => handleSlotDragOver(event, index)}
						ondragleave={(event) => handleSlotDragLeave(event, index)}
						ondrop={(event) => handleSlotDrop(event, index)}
						onkeydown={handleDropzoneKey}
					>
						{#if screenshots[index]}
							<img
								src={(screenshots[index] as ScreenshotEntry).previewUrl}
								alt={(screenshots[index] as ScreenshotEntry).name}
								class="pointer-events-none absolute inset-0 h-full w-full object-cover"
							/>
							<button
								type="button"
								class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/0 text-zinc-200 opacity-0 transition group-hover:bg-zinc-950/70 group-hover:opacity-100"
								onclick={() => openPreview(screenshots[index] as ScreenshotEntry)}
							>
								<span class="text-sm font-semibold">Click to preview</span>
								<span class="truncate px-4 text-xs text-zinc-200/80">
									{(screenshots[index] as ScreenshotEntry).name}
								</span>
							</button>
						{:else}
							<div class="pointer-events-none text-sm text-zinc-400">
								<p>Drop image #{index + 1} here</p>
								<p class="text-xs text-zinc-500">or use the Browse button above</p>
							</div>
						{/if}

						<input
							type="file"
							accept="image/*"
							class="hidden"
							multiple
							onchange={(event) => handleSlotFileInput(event, index)}
						/>
					</div>
				</div>
			{/each}
		</div>
	</div>
</Panel>

{#if previewEntry}
	<ModalShell
		open={Boolean(previewEntry)}
		title="Screenshot preview"
		onClose={closePreview}
		class="max-w-5xl"
	>
		<div class="space-y-2">
			<img
				src={previewEntry.previewUrl}
				alt={previewEntry.name}
				class="max-h-[75vh] w-full rounded-lg border border-zinc-800 object-contain"
			/>
			<p class="truncate text-center text-sm text-zinc-300">{previewEntry.name}</p>
		</div>
	</ModalShell>
{/if}
