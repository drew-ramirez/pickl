<script lang="ts">
  import { onMount } from 'svelte';
  import PickemsCalendarPanel from './PickemsCalendarPanel.svelte';
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import Notice from '$lib/components/system/Notice.svelte';

  const {
    open,
    collectionId,
    tournamentId,
    tournamentName,
    currentCloseAt,
    onClose,
    onComplete,
  } = $props();

  let pickerEl = $state.raw<HTMLInputElement | null>(null);
  let prefersNative = $state(false);
  let showCalendar = $state(false);
  let localCloseAt = $state('');
  let saving = $state(false);
  let errorMessage = $state<string | null>(null);

  const hasTournament = $derived(Boolean(tournamentId));
  const modalTitle = $derived(
    tournamentName
      ? `Schedule Pick'Em lock for ${tournamentName}`
      : "Schedule Pick'Em lock",
  );

  let minValue = $state(toLocalInput(new Date().toISOString()));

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

  function resetState() {
    errorMessage = null;
    saving = false;
    minValue = toLocalInput(new Date().toISOString());

    if (currentCloseAt) {
      localCloseAt = toLocalInput(currentCloseAt);
    } else {
      localCloseAt = '';
    }
    showCalendar = false;
  }

  let previousBodyOverflow = '';

  $effect(() => {
    if (open) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = previousBodyOverflow;
    }
  });

  onMount(() => {
    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  });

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
            autoCloseAt: closeAt,
          }),
        },
      );

      const result = await response.json();
      if (!response.ok) {
        const reason =
          typeof result?.error === 'string'
            ? result.error
            : "failed to update pick'em schedule.";
        throw new Error(reason);
      }

      onComplete?.(result?.data?.autoCloseAt ?? null);
      closeModal();
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : 'failed to save settings. try again.';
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

  $effect(() => {
    if (open) {
      resetState();
    }
  });
</script>

<svelte:window onkeydown={handleWindowKey} />

<ModalShell
  {open}
  title={modalTitle}
  description="Set a deadline to lock Pick'Em submissions. After this time, predictions can no longer be edited."
  onClose={closeModal}
  class="max-w-lg"
>
  <form class="space-y-5" onsubmit={handleSubmit}>
    <label class="ui-label">
      Lock submissions at
      <div class="relative">
        <input
          type="datetime-local"
          bind:this={pickerEl}
          class="ui-input w-full pr-10"
          bind:value={localCloseAt}
          oninput={(event) => {
            localCloseAt = (event.currentTarget as HTMLInputElement).value;
          }}
          disabled={!hasTournament || saving}
          min={minValue}
        />
        <button
          type="button"
          class="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-300"
          aria-label="open date picker"
          onclick={openPicker}
        >
          <svg
            viewBox="0 0 20 20"
            class="h-4 w-4 fill-current"
            aria-hidden="true"
          >
            <path
              d="M6 2a1 1 0 1 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 1 1 2 0v1Zm11 6H3v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8ZM4 7h12V6a1 1 0 0 0-1-1h-1v1a1 1 0 1 1-2 0V5H7v1a1 1 0 1 1-2 0V5H4a1 1 0 0 0-1 1v1Z"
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
    </label>

    <p class="text-xs text-zinc-500">
      Time is saved in your local timezone. Pick'Em locks automatically at this
      moment.
    </p>

    {#if errorMessage}
      <Notice tone="danger" role="alert">{errorMessage}</Notice>
    {/if}

    <div class="flex flex-wrap justify-end gap-2 pt-2">
      <button
        type="button"
        class="ui-button ui-button--ghost"
        onclick={closeModal}
        disabled={saving}
      >
        Cancel
      </button>
      <button
        type="button"
        class="ui-button ui-button--ghost"
        onclick={clearSchedule}
        disabled={!hasTournament || saving || !currentCloseAt}
      >
        Clear schedule
      </button>
      <button
        type="submit"
        class="ui-button"
        disabled={!hasTournament || saving}
      >
        {#if saving}Saving...{:else}Save schedule{/if}
      </button>
    </div>
  </form>
</ModalShell>

<style>
  :global(input[type='datetime-local']::-webkit-calendar-picker-indicator) {
    opacity: 0;
  }

  :global(input[type='datetime-local']) {
    color-scheme: dark;
    accent-color: rgb(236 72 153);
  }
</style>
