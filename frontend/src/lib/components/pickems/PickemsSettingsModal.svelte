<script lang="ts">
  import { onMount } from 'svelte';

  // destructure directly from $props();
  const {
    open,
    collectionId,
    tournamentId,
    tournamentName,
    currentCloseAt,
    onClose,
    onComplete
  } = $props();

  // local state
  let localCloseAt = $state('');
  let saving = $state(false);
  let errorMessage = $state<string | null>(null);

  // derived from reactive props
  const hasTournament = $derived(Boolean(tournamentId));
  const modalTitle = $derived(
    tournamentName ? `Schedule Pick'Em lock for ${tournamentName}` : "Schedule Pick'Em lock"
  );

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

  let minValue = $state(toLocalInput(new Date().toISOString()));

  function resetState() {
    errorMessage = null;
    saving = false;
    minValue = toLocalInput(new Date().toISOString());
    localCloseAt = currentCloseAt ? toLocalInput(currentCloseAt) : '';
  }

  // reset whenever modal opens
  $effect(() => {
    if (open) resetState();
  });

  onMount(() => {
    if (open) resetState();
  });

  function closeModal() {
    onClose?.();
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
          typeof result?.error === 'string' ? result.error : "Failed to update Pick'Em schedule.";
        throw new Error(reason);
      }

      onComplete?.(result?.data?.autoCloseAt ?? null);
      closeModal();
    } catch (error) {
      console.error('[pickems] failed to update close time', error);
      errorMessage =
        error instanceof Error ? error.message : 'Failed to save settings. Please try again.';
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

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      errorMessage = 'Please provide a valid date & time.';
      return;
    }

    await submit(parsed.toISOString());
  }

  async function clearSchedule() {
    localCloseAt = '';
    await submit(null);
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
  >
    <div class="w-full max-w-lg rounded-2xl border border-slate-800/70 bg-slate-950/95 p-6 shadow-lg">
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
              d="M5.22 5.22a.75.75 0 011.06 0L10 8.94l3.72-3.72a.75.75 0 111.06 1.06L11.06 10l3.72 3.72a.75.75 0 11-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 11-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 010-1.06z"
              clip-rule="evenodd"
            />
          </svg>
        </button>
      </header>

      <form class="mt-5 space-y-5" onsubmit={handleSubmit}>
        <div class="space-y-2">
          <label
            for="pickems-close-at"
            class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500"
          >
            Lock submissions at
          </label>
          <input
            id="pickems-close-at"
            type="datetime-local"
            class="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none focus:ring-0 disabled:opacity-60"
            bind:value={localCloseAt}
            disabled={!hasTournament || saving}
            min={minValue}
          />
          <p class="text-xs text-slate-500">
            Time is saved in your local timezone. Pick'Ems will lock automatically at this moment.
          </p>
        </div>

        {#if errorMessage}
          <div class="rounded-lg border border-rose-600/60 bg-rose-600/10 px-3 py-2 text-sm text-rose-200">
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
    </div>
  </div>
{/if}
