<script lang="ts">
	import { onMount } from 'svelte';
	import PickemsCalendarPanel from './PickemsCalendarPanel.svelte';

	// destructure from $props
	const {
		open,
		collectionId,
		tournamentId,
		tournamentName,
		currentCloseAt,
		computationStatus = 'open',
		computationCompletedAt = null,
		computationError = null,
		onClose,
		onComplete,
		onCompute,
		onStatusChange
	} = $props();

	// native input ref
	let pickerEl = $state.raw<HTMLInputElement | null>(null);

	// whether to use native picker (mobile) instead of custom one
	let prefersNative = $state(false);

	// controls custom calendar visibility
	let showCalendar = $state(false);

	// local state
	let localCloseAt = $state('');
	type SettingsMode = 'schedule' | 'compute';
	let mode = $state<SettingsMode>('schedule');
	let saving = $state(false);
	let errorMessage = $state<string | null>(null);
	let computeConfirming = $state(false);
	let computeSubmitting = $state(false);
	let computeError = $state<string | null>(null);
	let computeSuccess = $state(false);

	// derived
	const hasTournament = $derived(Boolean(tournamentId));
	const modalTitle = $derived(
		mode === 'schedule'
			? tournamentName
				? `Schedule Pick'Em lock for ${tournamentName}`
				: "Schedule Pick'Em lock"
			: tournamentName
				? `Compute Pick'Em results for ${tournamentName}`
				: "Compute Pick'Em results"
	);
	const normalizedStatus = $derived<
		'open' | 'processing' | 'processed'
	>(() => {
		if (computationStatus === 'processing') return 'processing';
		if (computationStatus === 'processed' || computationStatus === 'completed') return 'processed';
		return 'open';
	});
	const computeDisabledReason = $derived(
		(() => {
			if (!collectionId) return 'Collection context is unavailable.';
			if (!tournamentId) return "Select a tournament to enable Pick'Em computation.";
			if (normalizedStatus === 'processing') return "Pick'Em computation is already running.";
			if (normalizedStatus === 'processed') return "Pick'Em results are already processed.";
			return null;
		})()
	);
	const computeDisabled = $derived(Boolean(computeDisabledReason));
	const statusDescriptor = $derived(() => {
		if (normalizedStatus === 'processing') {
			return {
				label: "Results processing…",
				class: 'text-amber-200',
				badge: 'border border-amber-400/40 bg-amber-500/10 text-amber-100'
			};
		}
		if (normalizedStatus === 'processed') {
			return {
				label: 'Results processed',
				class: 'text-emerald-200',
				badge: 'border border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
			};
		}
		return {
			label: 'Awaiting computation',
			class: 'text-slate-300',
			badge: 'border border-slate-700/70 bg-slate-800/60 text-slate-200'
		};
	});

	function toLocalInput(value: string): string {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return '';
		const year = date.getFullYear();
		const month = `${date.getMonth() + 1}`.padStart(2, '0');
		const day = `${date.getDate()}`.padStart(2, '0');
		const hours = `${date.getHours()}`.padStart(2, '0');
		const minutes = `${date.getMinutes()}`.padStart(2, '0');
		return `${year}-${month}-${day}T${hours}:${minutes}`;
	}

	function fromLocalInput(value: string): Date | null {
		if (!value) return null;
		const [datePart, timePart] = value.split('T');
		if (!datePart) return null;
		const [y, m, d] = datePart.split('-').map((v) => Number(v));
		const [hh = '0', mm = '0'] = (timePart ?? '').split(':');
		const date = new Date();
		date.setFullYear(y, m - 1, d);
		date.setHours(Number(hh), Number(mm), 0, 0);
		return Number.isNaN(date.getTime()) ? null : date;
	}

	function formatTimestamp(value: string | null): string | null {
		if (!value) return null;
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) return null;
		return date.toLocaleString();
	}

	let minValue = $state(toLocalInput(new Date().toISOString()));

	function resetState() {
		errorMessage = null;
		saving = false;
		computeConfirming = false;
		computeSubmitting = false;
		computeError = null;
		computeSuccess = false;
		minValue = toLocalInput(new Date().toISOString());
		mode = 'schedule';

		if (currentCloseAt) {
			localCloseAt = toLocalInput(currentCloseAt);
		} else {
			localCloseAt = '';
		}
		showCalendar = false;
	}

	let previousBodyOverflow = '';

	$effect(() => {
		// when modal opens, lock scroll
		if (open) {
			resetState();
			previousBodyOverflow = document.body.style.overflow;
			document.body.style.overflow = 'hidden';
		} else {
			// when modal closes, restore
			document.body.style.overflow = previousBodyOverflow;
		}
	});

	// if the component ever unmounts while open, make sure we restore
	onMount(() => {
		return () => {
			document.body.style.overflow = previousBodyOverflow;
		};
	});

	$effect(() => {
		if (mode === 'compute') {
			showCalendar = false;
		} else {
			computeConfirming = false;
			computeError = null;
		}
	});

	type ComputePayload = {
		collectionId: string;
		tournamentId: string;
		tournamentName: string | null;
	};

	function closeModal() {
		onClose?.();
	}

	function openPicker() {
		if (prefersNative) {
			const el = pickerEl as any;
			if (el?.showPicker) el.showPicker();
			else pickerEl?.focus();
			return;
		}
		showCalendar = true;
	}

	function handleInputChange(event: Event) {
		const value = (event.target as HTMLInputElement).value;
		localCloseAt = value;
	}

	function handleWindowKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			showCalendar = false;
		}
	}

	async function submit(closeAt: string | null) {
		if (!tournamentId) return;

		saving = true;
		errorMessage = null;
		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(collectionId)}/pickems/settings`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						tournamentId,
						autoCloseAt: closeAt
					})
				}
			);

			const result = await response.json();
			if (!response.ok) {
				const reason =
					typeof result?.error === 'string' ? result.error : "failed to update pick'em schedule.";
				throw new Error(reason);
			}

			onComplete?.(result?.data?.autoCloseAt ?? null);
			closeModal();
		} catch (error) {
			console.error('[pickems] failed to update close time', error);
			errorMessage = error instanceof Error ? error.message : 'failed to save settings. try again.';
		} finally {
			saving = false;
		}
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!hasTournament) return;

		const trimmed = localCloseAt.trim();
		if (!trimmed.length) {
			await submit(null);
			return;
		}

		const parsed = fromLocalInput(trimmed);
		if (!parsed) {
			errorMessage = 'please provide a valid date and time.';
			return;
		}

		await submit(parsed.toISOString());
	}

	async function clearSchedule() {
		localCloseAt = '';
		await submit(null);
	}

	function broadcastStatusUpdate(
		status: 'open' | 'processing' | 'processed',
		computedAt: string | null = null
	) {
		if (typeof window === 'undefined') return;
		if (!collectionId || !tournamentId) return;
		window.dispatchEvent(
			new CustomEvent('pickems:status-updated', {
				detail: {
					collectionId,
					tournamentId,
					status,
					computedAt
				}
			})
		);
	}

	function requestComputeConfirmation() {
		if (computeDisabled) {
			computeError = computeDisabledReason ?? 'Pick\'Em computation is currently unavailable.';
			return;
		}
		computeConfirming = true;
		computeError = null;
	}

	async function runComputation() {
		if (computeDisabled || !tournamentId) return;
		computeSubmitting = true;
		computeError = null;
		try {
			const response = await fetch(
				`/api/collections/${encodeURIComponent(collectionId)}/pickems/compute`,
				{
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						tournamentId
					})
				}
			);
			const result = await response.json().catch(() => ({}));
			if (!response.ok) {
				const reason =
					typeof result?.error === 'string'
						? result.error
						: 'Failed to start Pick\'Em computation.';
				throw new Error(reason);
			}

			const payload: ComputePayload = {
				collectionId,
				tournamentId,
				tournamentName: tournamentName ?? null
			};
			if (typeof onCompute === 'function') {
				onCompute(payload);
			}
			onStatusChange?.('processing', null);
			broadcastStatusUpdate('processing', null);
			computeSuccess = true;
			computeConfirming = false;
			setTimeout(() => {
				closeModal();
			}, 1500);
		} catch (error) {
			console.error('[pickems] failed to start computation', error);
			computeError =
				error instanceof Error ? error.message : 'Failed to start Pick\'Em computation.';
		} finally {
			computeSubmitting = false;
		}
	}
</script>

<svelte:window onkeydown={handleWindowKey} />

{#if open}
	<div
		class="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
		role="dialog"
		aria-modal="true"
	>
		<div
			class="w-full max-w-lg rounded-2xl border border-slate-800/70 bg-slate-950/95 p-6 shadow-lg"
		>
			<header class="flex items-start justify-between gap-6">
				<div class="space-y-2">
					<h2 class="text-lg font-semibold text-slate-100">{modalTitle}</h2>
					<p class="text-sm text-slate-400">
						Set a deadline to lock Pick'Em submissions. After this time, predictions can no longer
						be edited.
					</p>
				</div>
				<button
					type="button"
					class="rounded-full border border-slate-700/60 p-2 text-slate-300 hover:text-slate-100"
					onclick={closeModal}
					aria-label="Close"
				>
					<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
						<path
							fill-rule="evenodd"
							d="M5.22 5.22a.75.75 0 0 1 1.06 0L10 8.94l3.72-3.72a.75.75 0 1 1 1.06 1.06L11.06 10l3.72 3.72a.75.75 0 1 1-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 1 1-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 0 1 0-1.06Z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>
			</header>

			<div class="mt-5 space-y-2">
				<label class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500" for="pickems-mode">
					Action
				</label>
				<select
					id="pickems-mode"
					class="w-full rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none focus:ring-0"
					bind:value={mode}
				>
					<option value="schedule">Schedule lock</option>
					<option value="compute">Close & compute results</option>
				</select>
			</div>

			{#if mode === 'schedule'}
				<form class="mt-5 space-y-5" onsubmit={handleSubmit}>
					<div class="space-y-2">
						<label
							for="pickems-close-at"
							class="text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase"
						>
							Lock submissions at
						</label>

						<div class="relative">
							<input
								id="pickems-close-at"
								type="datetime-local"
								bind:this={pickerEl}
								class="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 pr-10 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none disabled:opacity-60"
								bind:value={localCloseAt}
								oninput={handleInputChange}
								disabled={!hasTournament || saving}
								min={minValue}
							/>

							<button
								type="button"
								class="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-slate-200 hover:text-white focus-visible:ring-2 focus-visible:ring-pink-500/50 focus-visible:outline-none"
								aria-label="open date picker"
								onclick={openPicker}
							>
								<svg viewBox="0 0 20 20" class="h-4 w-4 fill-current" aria-hidden="true">
									<path
										d="M6 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 1 1 2 0v1Zm11 6H3v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8ZM4 7h12V6a1 1 0 0 0-1-1h-1v1a1 1 0 1 1-2 0V5H7v1a1 1 0 1 1-2 0V5H4a1 1 0 0 0-1 1v1Z"
									/>
								</svg>
							</button>

							{#if showCalendar}
								<PickemsCalendarPanel
									value={localCloseAt}
									min={minValue}
									onChange={(next) => (localCloseAt = next)}
									onClose={() => (showCalendar = false)}
								/>
							{/if}
						</div>

						<p class="text-xs text-slate-500">
							Time is saved in the local timezone. Pick'Em will lock automatically at this moment.
						</p>
					</div>

					{#if errorMessage}
						<div
							class="rounded-lg border border-rose-600/60 bg-rose-600/10 px-3 py-2 text-sm text-rose-200"
						>
							{errorMessage}
						</div>
					{/if}

					<div class="flex flex-wrap justify-end gap-2 pt-2">
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500 disabled:opacity-50"
							onclick={closeModal}
							disabled={saving}
						>
							Cancel
						</button>
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500 disabled:opacity-40"
							onclick={clearSchedule}
							disabled={!hasTournament || saving || !currentCloseAt}
						>
							Clear schedule
						</button>
						<button
							type="submit"
							class="rounded-md border border-pink-600/70 bg-pink-500/20 px-4 py-1.5 text-sm font-semibold text-pink-100 transition hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
							disabled={!hasTournament || saving}
						>
							{#if saving}
								Saving...
							{:else}
								Save schedule
							{/if}
						</button>
					</div>
				</form>
			{:else}
				<div class="mt-5 space-y-5">
					<div class="rounded-xl border border-slate-800/70 bg-slate-900/40 p-4 text-sm text-slate-300">
						<p>
							Run the Pick'Em computation to finalize submissions for the selected tournament. This
							will signal that all matches have concluded and begin scoring entries.
						</p>
					</div>
					<div class={`rounded-xl ${statusDescriptor.badge} p-4`}>
						<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
							Status
						</p>
						<p class={`mt-1 text-base font-semibold ${statusDescriptor.class}`}>
							{statusDescriptor.label}
						</p>
						{#if normalizedStatus === 'processed' && computationCompletedAt}
							<p class="text-xs text-slate-400">
								Processed on {formatTimestamp(computationCompletedAt) ?? computationCompletedAt}
							</p>
						{/if}
						{#if computationError}
							<p class="text-xs text-rose-300">Last run error: {computationError}</p>
						{/if}
					</div>
					<div class="space-y-1 text-xs text-slate-400">
						<div>
							Collection:{' '}
							<span class="font-mono text-slate-200">{collectionId ?? '—'}</span>
						</div>
						<div>
							Tournament:{' '}
							<span class="font-mono text-slate-200">{tournamentId ?? '—'}</span>
						</div>
					</div>
					{#if computeError}
						<p class="text-xs text-rose-300">{computeError}</p>
					{:else if computeDisabledReason}
						<p class="text-xs text-amber-300">{computeDisabledReason}</p>
					{/if}
					{#if computeSuccess}
						<p class="text-sm text-emerald-300">
							Pick'Em computation has been started. Results will update shortly.
						</p>
					{:else}
						{#if computeConfirming}
							<div class="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100">
								This will close Pick'Em submissions and immediately start processing results. Are you
								sure you want to continue?
							</div>
						{/if}
					{/if}
					<div class="flex justify-end gap-2 pt-2">
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500 disabled:opacity-50"
							onclick={() => {
								if (computeSubmitting) return;
								if (computeConfirming) {
                                    computeConfirming = false;
								} else {
									closeModal();
								}
							}}
							disabled={computeSubmitting}
						>
							{computeConfirming ? 'Back' : 'Cancel'}
						</button>
						{#if !computeSuccess}
							<button
								type="button"
								class="rounded-md border border-pink-600/70 bg-pink-500/20 px-4 py-1.5 text-sm font-semibold text-pink-100 transition hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
								disabled={computeDisabled || computeSubmitting}
								onclick={() => {
									if (computeConfirming) {
										runComputation();
									} else {
										requestComputeConfirmation();
									}
								}}
								data-action="close-pickems"
								data-collection-id={collectionId}
								data-tournament-id={tournamentId ?? undefined}
							>
								{#if computeSubmitting}
									Starting…
								{:else if computeConfirming}
									Confirm & run
								{:else}
									Run Pick'Em computation
								{/if}
							</button>
						{/if}
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	/* keep native indicator hidden since we draw our own icon */
	:global(input[type='datetime-local']::-webkit-calendar-picker-indicator) {
		opacity: 0;
	}

	/* request dark controls for browsers that still fall back to native */
	:global(input[type='datetime-local']) {
		color-scheme: dark;
		accent-color: rgb(236 72 153);
	}
</style>
