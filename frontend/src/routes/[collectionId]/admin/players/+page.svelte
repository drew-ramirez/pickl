<script lang="ts">
  import {
    COLLECTION_PLAYER_PLATFORM_OPTIONS,
    DEFAULT_RIOT_PLATFORM_ID,
  } from '$lib/types/collection-player';
  import type {
    CollectionPlayerJson,
    RiotPlatformId,
  } from '$lib/types/collection-player';
  import { formatRiotIdForDisplay } from '$lib/utils/riot-links';
  import { getProfileIconUrl } from '$lib/utils/riot-assets';
  import type { PageData } from './$types';

  type ImportResult = {
    status: 'imported' | 'updated' | 'skipped' | 'error';
    input: string;
    riotId?: string;
    platformId?: RiotPlatformId;
    puuid?: string;
    error?: string;
  };

  const props = $props<{ data: PageData }>();

  let players = $state<CollectionPlayerJson[]>(props.data.players ?? []);
  let platformId = $state<RiotPlatformId>(DEFAULT_RIOT_PLATFORM_ID);
  let rawText = $state('');
  let importing = $state(false);
  let importError = $state<string | null>(null);
  let results = $state<ImportResult[]>([]);
  const importPlaceholder = 'Game Name#TAG\nSecond Player#TAG';

  const successfulCount = $derived(
    results.filter(
      (result) => result.status === 'imported' || result.status === 'updated',
    ).length,
  );

  function formatDate(value: string | null) {
    if (!value) return 'Never';
    const date = new Date(value);
    return Number.isFinite(date.valueOf()) ? date.toLocaleString() : 'Never';
  }

  function resultClass(status: ImportResult['status']) {
    if (status === 'imported')
      return 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200';
    if (status === 'updated')
      return 'border-sky-400/40 bg-sky-400/10 text-sky-200';
    if (status === 'skipped')
      return 'border-zinc-500/40 bg-zinc-500/10 text-zinc-200';
    return 'border-rose-400/40 bg-rose-400/10 text-rose-200';
  }

  async function importPlayers() {
    if (importing) return;
    importError = null;
    results = [];
    importing = true;

    try {
      const response = await fetch(
        `/api/collections/${encodeURIComponent(props.data.collectionId)}/players/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platformId, rawText }),
        },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body?.error ?? 'Import failed.');
      }

      results = Array.isArray(body?.data?.results) ? body.data.results : [];
      players = Array.isArray(body?.data?.players)
        ? body.data.players
        : players;
    } catch (err) {
      importError = err instanceof Error ? err.message : 'Import failed.';
    } finally {
      importing = false;
    }
  }
</script>

<section class="space-y-6">
  <h1 class="sr-only">Players</h1>

  <section
    class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel)] p-4"
  >
    <form class="grid gap-4" onsubmit={(event) => event.preventDefault()}>
      <div class="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <label class="ui-label" for="default-platform">
          Import Region
          <select
            id="default-platform"
            class="ui-select mt-1 w-full"
            aria-describedby="import-region-help"
            value={platformId}
            onchange={(event) =>
              (platformId = (event.currentTarget as HTMLSelectElement)
                .value as RiotPlatformId)}
          >
            {#each COLLECTION_PLAYER_PLATFORM_OPTIONS as option}
              <option value={option.value}
                >{option.label} ({option.value})</option
              >
            {/each}
          </select>
          <span
            id="import-region-help"
            class="mt-1 block text-xs text-[var(--text-subtle)]"
          >
            Applies to every row in this import.
          </span>
        </label>

        <label class="ui-label" for="riot-id-import">
          Riot IDs
          <textarea
            id="riot-id-import"
            class="ui-textarea mt-1 min-h-44 w-full font-mono text-sm"
            placeholder={importPlaceholder}
            value={rawText}
            oninput={(event) =>
              (rawText = (event.currentTarget as HTMLTextAreaElement).value)}
          ></textarea>
        </label>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        {#if importError}
          <p class="text-sm font-semibold text-rose-300" role="alert">
            {importError}
          </p>
        {:else if results.length}
          <p
            class="text-sm font-semibold text-[var(--text-muted)]"
            role="status"
          >
            {successfulCount} saved, {results.length - successfulCount} skipped or
            failed
          </p>
        {:else}
          <span aria-hidden="true"></span>
        {/if}

        <button
          type="button"
          class="ui-button"
          disabled={importing || !rawText.trim()}
          onclick={importPlayers}
        >
          {importing ? 'Importing...' : 'Import Players'}
        </button>
      </div>
    </form>
  </section>

  {#if results.length}
    <section
      class="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel)]"
      aria-label="Import results"
    >
      <table class="min-w-full divide-y divide-[var(--border-default)] text-sm">
        <thead
          class="bg-[var(--surface-panel-muted)] text-left text-xs text-[var(--text-subtle)] uppercase"
        >
          <tr>
            <th class="px-4 py-3 font-semibold">Status</th>
            <th class="px-4 py-3 font-semibold">Input</th>
            <th class="px-4 py-3 font-semibold">Resolved</th>
            <th class="px-4 py-3 font-semibold">Error</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--border-default)]">
          {#each results as result}
            <tr>
              <td class="px-4 py-3">
                <span
                  class={`inline-flex rounded-[5px] border px-2 py-1 text-xs font-semibold ${resultClass(
                    result.status,
                  )}`}
                >
                  {result.status}
                </span>
              </td>
              <td class="px-4 py-3 text-[var(--text-default)]"
                >{result.input}</td
              >
              <td class="px-4 py-3 text-[var(--text-muted)]">
                {formatRiotIdForDisplay(result.riotId) || '-'}
                {#if result.platformId}
                  <span class="text-[var(--text-subtle)]"
                    >({result.platformId})</span
                  >
                {/if}
              </td>
              <td class="px-4 py-3 text-[var(--text-muted)]">
                {result.error ?? '-'}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}

  <section
    class="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel)]"
    aria-label="Imported players"
  >
    <table class="min-w-full divide-y divide-[var(--border-default)] text-sm">
      <thead
        class="bg-[var(--surface-panel-muted)] text-left text-xs text-[var(--text-subtle)] uppercase"
      >
        <tr>
          <th class="px-4 py-3 font-semibold">Player</th>
          <th class="px-4 py-3 font-semibold">Platform</th>
          <th class="px-4 py-3 font-semibold">Updated</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--border-default)]">
        {#if players.length === 0}
          <tr>
            <td
              colspan="3"
              class="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
            >
              No imported players.
            </td>
          </tr>
        {:else}
          {#each players as player (player.puuid)}
            <tr>
              <td class="px-4 py-3">
                <div class="flex min-w-0 items-center gap-3">
                  <img
                    class="h-9 w-9 rounded-[6px] border border-[var(--border-default)] bg-black/35"
                    src={getProfileIconUrl(player.profileIconId ?? 29)}
                    alt=""
                  />
                  <div class="min-w-0">
                    <p
                      class="truncate font-semibold text-[var(--text-default)]"
                    >
                      {formatRiotIdForDisplay(player.riotId)}
                    </p>
                  </div>
                </div>
              </td>
              <td class="px-4 py-3 text-[var(--text-muted)]">
                {player.platformId}
                <span class="text-[var(--text-subtle)]"
                  >/ {player.accountRegion}</span
                >
              </td>
              <td class="px-4 py-3 text-[var(--text-muted)]"
                >{formatDate(player.updatedAt)}</td
              >
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </section>
</section>
