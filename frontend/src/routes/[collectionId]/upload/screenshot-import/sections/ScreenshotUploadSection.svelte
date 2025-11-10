<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import type { ScreenshotEntry } from '../types';

	const p = $props<{
		screenshots: Array<ScreenshotEntry | null>;
	}>();

	const screenshots = $derived(p.screenshots);

	const dispatch = createEventDispatcher();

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

<section
	class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40"
>
	<header class="mb-6 space-y-2">
		<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 1</p>
		<h1 class="text-2xl font-semibold text-slate-50">Upload scoreboard + stat screenshots</h1>
		<p class="text-sm text-slate-400">
			Drop or browse the four images (scoreboard and stats tabs). These stay on-device until you run
			the parser.
		</p>
	</header>

	<div class="mb-5 flex flex-wrap items-center justify-between gap-4">
		<p class="text-sm text-slate-400">PNG, JPG or WebP — upload each slot individually.</p>
		<div class="flex items-center gap-3">
			<label
				class="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-pink-500/70 bg-pink-500/10 px-4 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/20"
			>
				Browse files
				<input
					type="file"
					accept="image/*"
					multiple
					class="hidden"
					onchange={handleGlobalFileInput}
				/>
			</label>
			<button
				type="button"
				class="inline-flex h-9 items-center justify-center rounded-lg border border-slate-700/60 bg-slate-900/40 px-4 text-sm font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-50"
				onclick={clearAll}
			>
				Clear all 
			</button>
		</div>
	</div>

	<div class="grid gap-5 md:grid-cols-2">
		{#each slotLabels as label, index}
			<div class="overflow-hidden rounded-2xl bg-slate-900/40">
				<div class="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
					<div>
						<p class="text-sm font-semibold text-slate-100">{label}</p>
						<p class="text-[11px] text-slate-500">Drop or browse a single image</p>
					</div>
					{#if screenshots[index]}
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="rounded-full border border-slate-700/60 p-1 text-slate-300 transition hover:border-pink-400 hover:text-pink-100"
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
								class="text-xs text-pink-200 hover:text-pink-100"
								onclick={() => remove(index)}
							>
								Remove
							</button>
						</div>
					{/if}
				</div>

				<div
					class={`group relative mx-3 mb-3 flex h-[250px] items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-800/50 bg-slate-950/10 transition ${
						dropTarget === index ? 'border-pink-500 bg-pink-500/5' : ''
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
							class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/0 text-slate-200 opacity-0 transition group-hover:bg-slate-950/50 group-hover:opacity-100"
							onclick={() => openPreview(screenshots[index] as ScreenshotEntry)}
						>
							<span class="text-sm font-semibold">Click to preview</span>
							<span class="truncate px-4 text-[11px] text-slate-200/80">
								{(screenshots[index] as ScreenshotEntry).name}
							</span>
						</button>
					{:else}
						<div class="pointer-events-none text-sm text-slate-400">
							<p>Drop image #{index + 1} here</p>
							<p class="text-[11px] text-slate-500">or use the Browse button above</p>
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

	{#if previewEntry}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
			role="dialog"
			aria-modal="true"
		>
			<div
				class="fixed inset-0"
				role="button"
				tabindex="0"
				aria-label="Close screenshot preview"
				onclick={closePreview}
				onkeydown={handleBackdropKey}
			></div>

			<div
				class="relative max-h-[90vh] w-full max-w-5xl rounded-2xl border border-slate-800 bg-slate-900 p-4"
			>
				<button
					type="button"
					class="absolute right-4 top-4 rounded-full border border-slate-700/70 px-3 py-1 text-xs text-slate-300 transition hover:border-pink-400 hover:text-pink-100"
					onclick={closePreview}
				>
					Close
				</button>
				<img
					src={previewEntry.previewUrl}
					alt={previewEntry.name}
					class="max-h-[75vh] w-full rounded-xl object-contain"
				/>
				<p class="mt-3 truncate text-center text-sm text-slate-300">{previewEntry.name}</p>
			</div>
		</div>
	{/if}
</section>
