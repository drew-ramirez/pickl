<script lang="ts">
  import Notice from '$lib/components/system/Notice.svelte';
  import { champions } from '$lib/data/champions';
  import {
    applyBulkReviewResolutions,
    NO_BAN_RESOLUTION,
    reviewFieldKey,
    validateBulkReviewResolutions,
    type BulkReviewResolutions,
    type BulkReviewCandidatePayload,
    type BulkReviewSide,
    type BulkReviewSlot,
  } from '$lib/domain/bulk-import-review';
  import type { PageData } from './$types';

  type ReviewSummary = {
    entryId: string;
    batchId: string;
    gameKey: string;
    status: 'pending_review' | 'completed';
    unresolvedBans: number;
    unresolvedPlayers: number;
    savedGameSlug: string | null;
  };

  type ReviewEntry = ReviewSummary & {
    sourceFolder: string;
    sourceHash: string;
    candidatePayload: BulkReviewCandidatePayload;
    reviewSlots: BulkReviewSlot[];
    scoreboard: {
      name: string;
      type: string;
      size: number;
      width: number | null;
      height: number | null;
    };
  };

  const props = $props<{ data: PageData }>();
  const entries = $derived(props.data.entries as ReviewSummary[]);
  const selected = $derived(props.data.selected as ReviewEntry | null);
  const pending = $derived(
    entries.filter((entry) => entry.status === 'pending_review'),
  );
  const completedCount = $derived(
    entries.filter((entry) => entry.status === 'completed').length,
  );
  const championNames = champions.map((champion) => champion.displayName);

  function teamForSide(side: BulkReviewSide) {
    return selected?.candidatePayload.teams.find((team) => team.name === side);
  }

  function initialResolutions(): BulkReviewResolutions {
    const resolutions: BulkReviewResolutions = { bans: {}, players: {} };
    if (!selected) return resolutions;
    for (const slot of selected.reviewSlots) {
      const key = reviewFieldKey(slot);
      const team = selected.candidatePayload.teams.find(
        (candidate) => candidate.name === slot.side,
      );
      if (slot.kind === 'ban') {
        const current = team?.bans?.[slot.slot];
        resolutions.bans[key] = typeof current === 'string' ? current : '';
      } else {
        const player = team?.players?.[slot.slot];
        const summoner =
          typeof player?.summoner === 'string' &&
          !player.summoner.startsWith('unreviewed-')
            ? player.summoner
            : '';
        const champion =
          typeof player?.champion === 'string' && player.champion !== 'UNKNOWN'
            ? player.champion
            : '';
        resolutions.players[key] = { summoner, champion };
      }
    }
    return resolutions;
  }

  let resolutions = $state<BulkReviewResolutions>(initialResolutions());
  let saving = $state(false);
  let errorMessage = $state('');
  let successMessage = $state('');

  const scoreboardUrl = $derived(
    selected
      ? `/api/collections/${encodeURIComponent(props.data.collectionId)}/bulk-review/${encodeURIComponent(selected.entryId)}/scoreboard`
      : '',
  );

  function entryHref(entryId: string): string {
    return `/${encodeURIComponent(props.data.collectionId)}/upload/bulk-review?entry=${encodeURIComponent(entryId)}`;
  }

  function cropViewBox(slot: BulkReviewSlot): string | null {
    if (!slot.bbox || slot.bbox.length !== 4) return null;
    const [top, left, bottom, right] = slot.bbox;
    const width = Math.max(1, right - left);
    const height = Math.max(1, bottom - top);
    const padding = Math.max(8, Math.round(Math.max(width, height) * 0.25));
    return `${Math.max(0, left - padding)} ${Math.max(0, top - padding)} ${width + padding * 2} ${height + padding * 2}`;
  }

  function chooseBan(slot: BulkReviewSlot, value: string) {
    resolutions.bans[reviewFieldKey(slot)] = value;
  }

  function candidateNames(slot: BulkReviewSlot): string[] {
    return (slot.candidates ?? [])
      .map((candidate) => candidate.displayName)
      .filter(Boolean);
  }

  async function saveGame() {
    if (!selected || selected.status !== 'pending_review') return;
    errorMessage = '';
    successMessage = '';
    const errors = validateBulkReviewResolutions(
      selected.reviewSlots,
      resolutions,
    );
    if (errors.length) {
      errorMessage = errors[0];
      return;
    }

    saving = true;
    try {
      const payload = applyBulkReviewResolutions(
        selected.candidatePayload,
        selected.reviewSlots,
        resolutions,
      );
      payload.bulkImportReview = {
        schemaVersion: 1,
        entryId: selected.entryId,
        sourceHash: selected.sourceHash,
        resolutions,
      };
      payload.logSummary = `Reviewed analyzed import ${selected.gameKey}`;
      const response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as { slug?: string; error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Failed to save game.');
      successMessage = body.slug ? `Saved ${body.slug}.` : 'Game saved.';
      const next = pending.find((entry) => entry.entryId !== selected.entryId);
      if (next) window.location.assign(entryHref(next.entryId));
      else window.location.reload();
    } catch (error) {
      errorMessage =
        error instanceof Error ? error.message : 'Failed to save game.';
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head><title>Bulk Match Review</title></svelte:head>

<datalist id="bulk-review-champions">
  {#each championNames as champion}
    <option value={champion}></option>
  {/each}
</datalist>
<datalist id="bulk-review-players">
  {#each props.data.playerSuggestions as player}
    <option value={player}></option>
  {/each}
</datalist>

<section class="mx-auto grid max-w-[1400px] gap-6">
  <header class="section-header flex flex-wrap items-end justify-between gap-4">
    <div>
      <p
        class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase"
      >
        Upload
      </p>
      <h1 class="text-2xl font-semibold text-[var(--text-default)]">
        Analyzed Game Review
      </h1>
      <p class="max-w-3xl text-sm text-[var(--text-muted)]">
        Confirm only the uncertain names, champions, and bans. Accepted stats
        and observations stay attached to the analyzed game.
      </p>
    </div>
    <div class="text-right text-sm text-[var(--text-muted)]">
      <strong class="block text-lg text-[var(--text-default)]"
        >{pending.length} remaining</strong
      >
      {completedCount} completed · {props.data.entries.length} total
    </div>
  </header>

  {#if errorMessage}
    <Notice tone="danger" role="alert">{errorMessage}</Notice>
  {:else if successMessage}
    <Notice tone="success" role="status">{successMessage}</Notice>
  {/if}

  {#if selected}
    <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,0.72fr)]">
      <section
        class="grid content-start gap-5"
        aria-labelledby="review-fields-heading"
      >
        <div class="panel grid gap-3 p-5">
          <label
            class="grid gap-1 text-sm font-medium text-[var(--text-default)]"
            for="review-game-select"
          >
            Review game
          </label>
          <select
            id="review-game-select"
            class="ui-input"
            value={selected.entryId}
            onchange={(event) =>
              window.location.assign(entryHref(event.currentTarget.value))}
          >
            {#each entries as entry}
              <option value={entry.entryId}>
                {entry.status === 'completed' ? '✓ ' : ''}{entry.gameKey} · {entry.unresolvedBans}
                bans · {entry.unresolvedPlayers} players
              </option>
            {/each}
          </select>
          <div class="flex flex-wrap gap-2 text-xs text-[var(--text-subtle)]">
            <span>Batch: {selected.batchId}</span>
            <span aria-hidden="true">·</span>
            <span>Source: {selected.sourceFolder}</span>
          </div>
        </div>

        <div>
          <h2
            id="review-fields-heading"
            class="text-lg font-semibold text-[var(--text-default)]"
          >
            Required confirmations
          </h2>
          <p class="text-sm text-[var(--text-muted)]">
            “No ban” is explicit; leaving a field blank will not save.
          </p>
        </div>

        {#each selected.reviewSlots as slot (reviewFieldKey(slot))}
          {@const key = reviewFieldKey(slot)}
          {@const team = teamForSide(slot.side)}
          {@const player =
            slot.kind === 'player' ? team?.players?.[slot.slot] : null}
          <fieldset class="panel grid gap-4 p-5">
            <legend class="px-1 font-semibold text-[var(--text-default)]">
              {slot.side}
              {slot.kind === 'ban'
                ? `ban ${slot.slot + 1}`
                : `player ${slot.slot + 1}`}
            </legend>

            {#if cropViewBox(slot) && selected.scoreboard.width && selected.scoreboard.height}
              <svg
                class="h-28 w-full rounded-[6px] border border-[var(--border-default)] bg-black"
                viewBox={cropViewBox(slot) ?? undefined}
                role="img"
                aria-label={`Scoreboard evidence for ${slot.side} ${slot.kind} ${slot.slot + 1}`}
              >
                <image
                  href={scoreboardUrl}
                  width={selected.scoreboard.width}
                  height={selected.scoreboard.height}
                ></image>
              </svg>
            {/if}

            {#if slot.kind === 'ban'}
              <label class="grid gap-1 text-sm text-[var(--text-default)]">
                Champion or no ban
                <input
                  class="ui-input"
                  list="bulk-review-champions"
                  value={resolutions.bans[key] === NO_BAN_RESOLUTION
                    ? ''
                    : resolutions.bans[key]}
                  placeholder="Choose a champion"
                  oninput={(event) =>
                    chooseBan(slot, event.currentTarget.value)}
                />
              </label>
              <div
                class="flex flex-wrap gap-2"
                aria-label="Recognition candidates"
              >
                {#each candidateNames(slot) as candidate}
                  <button
                    type="button"
                    class="ui-button ui-button--ghost ui-button--sm"
                    onclick={() => chooseBan(slot, candidate)}
                  >
                    {candidate}
                  </button>
                {/each}
                <button
                  type="button"
                  class="ui-button ui-button--ghost ui-button--sm"
                  aria-pressed={resolutions.bans[key] === NO_BAN_RESOLUTION}
                  onclick={() => chooseBan(slot, NO_BAN_RESOLUTION)}
                >
                  {resolutions.bans[key] === NO_BAN_RESOLUTION
                    ? '✓ No ban'
                    : 'No ban'}
                </button>
              </div>
              {#if slot.reason}
                <p class="text-xs text-[var(--text-subtle)]">
                  Detector note: {slot.reason}
                </p>
              {/if}
            {:else}
              {#if slot.reviewName}
                <label class="grid gap-1 text-sm text-[var(--text-default)]">
                  Player name
                  <input
                    class="ui-input"
                    list="bulk-review-players"
                    bind:value={resolutions.players[key].summoner}
                    autocomplete="off"
                    placeholder={typeof player?.summoner === 'string'
                      ? player.summoner
                      : 'Player name'}
                  />
                </label>
              {/if}
              {#if slot.reviewChampion}
                <label class="grid gap-1 text-sm text-[var(--text-default)]">
                  Champion
                  <input
                    class="ui-input"
                    list="bulk-review-champions"
                    bind:value={resolutions.players[key].champion}
                    autocomplete="off"
                    placeholder="Choose a champion"
                  />
                </label>
                {#if candidateNames(slot).length}
                  <div
                    class="flex flex-wrap gap-2"
                    aria-label="Recognition candidates"
                  >
                    {#each candidateNames(slot) as candidate}
                      <button
                        type="button"
                        class="ui-button ui-button--ghost ui-button--sm"
                        onclick={() =>
                          (resolutions.players[key].champion = candidate)}
                        >{candidate}</button
                      >
                    {/each}
                  </div>
                {/if}
              {/if}
            {/if}
          </fieldset>
        {/each}

        {#if selected.status === 'pending_review'}
          <div
            class="panel flex flex-wrap items-center justify-between gap-3 p-5"
          >
            <p class="text-sm text-[var(--text-muted)]">
              Saving writes this game through the normal collection game API and
              removes it from the pending queue.
            </p>
            <button
              type="button"
              class="ui-button"
              disabled={saving}
              onclick={saveGame}
            >
              {saving ? 'Saving…' : 'Save reviewed game'}
            </button>
          </div>
        {:else}
          <Notice tone="success"
            >Saved as {selected.savedGameSlug ?? 'a collection game'}.</Notice
          >
        {/if}
      </section>

      <aside
        class="grid content-start gap-3 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]"
        aria-labelledby="scoreboard-heading"
      >
        <div>
          <h2
            id="scoreboard-heading"
            class="text-lg font-semibold text-[var(--text-default)]"
          >
            Scoreboard evidence
          </h2>
          <p class="text-sm text-[var(--text-muted)]">
            Open the retained source at full size whenever a crop is unclear.
          </p>
        </div>
        <a href={scoreboardUrl} target="_blank" rel="noreferrer">
          <img
            src={scoreboardUrl}
            alt={`Scoreboard for ${selected.gameKey}`}
            class="max-h-[76vh] w-full rounded-[8px] border border-[var(--border-default)] bg-black object-contain"
          />
        </a>
      </aside>
    </div>
  {:else}
    <Notice tone="info"
      >No analyzed games have been queued for review yet.</Notice
    >
  {/if}
</section>
