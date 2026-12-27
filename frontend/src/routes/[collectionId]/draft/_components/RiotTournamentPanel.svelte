<script lang="ts">
  import type {
    TournamentAvailability,
    TournamentMatchView,
  } from '$lib/domain/riot-tournament';
  import type { Team } from '$lib/utils/teams';
  import { coreRoles } from '$lib/utils/teams';
  import Notice from '$lib/components/system/Notice.svelte';

  let {
    collectionId,
    teams = [],
    region = 'na',
  }: { collectionId: string; teams?: Team[]; region?: string } = $props();
  let availability = $state<TournamentAvailability | null>(null);
  let matches = $state<TournamentMatchView[]>([]);
  let running = $state(false);
  let error = $state('');
  let copied = $state('');
  let requestId = '';
  let requestFingerprint = '';
  const canCreate = $derived(
    teams.length === 2 &&
      teams.every((t) => coreRoles.every((role) => t.slots[role])),
  );
  const endpoint = $derived(
    `/api/collections/${encodeURIComponent(collectionId)}/riot-matches`,
  );
  const statusLabels = {
    creating: 'Creating code',
    waiting: 'Waiting for game',
    processing: 'Importing result',
    retrying: 'Waiting for Riot data',
    complete: 'Imported',
    failed: 'Needs attention',
    test: 'Test code',
  };

  async function refresh(signal?: AbortSignal) {
    try {
      const response = await fetch(endpoint, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Could not load tournament lobbies.');
      const body = await response.json();
      availability = body.availability;
      matches = body.data;
    } catch (cause) {
      if (!signal?.aborted)
        error =
          cause instanceof Error
            ? cause.message
            : 'Could not load tournament lobbies.';
    }
  }

  $effect(() => {
    void endpoint;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      await refresh(controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(poll, 15_000);
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  });

  async function generate() {
    if (running || !canCreate || region !== 'na' || !availability?.enabled)
      return;
    const roster = teams.map((team) => ({
      name: team.name,
      players: coreRoles.map((role) => ({
        role,
        riotId: team.slots[role]!.riotId,
      })),
    }));
    const fingerprint = JSON.stringify(roster);
    if (!requestId || fingerprint !== requestFingerprint) {
      requestId = crypto.randomUUID();
      requestFingerprint = fingerprint;
    }
    running = true;
    error = '';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, teams: roster }),
      });
      const body = await response.json();
      if (!response.ok) {
        requestId = '';
        throw new Error(body.error || 'Could not generate a tournament code.');
      }
      const match: TournamentMatchView = body.data;
      matches = [match, ...matches.filter((entry) => entry.id !== match.id)];
      if (match.code || match.status === 'failed') requestId = '';
    } catch (cause) {
      error =
        cause instanceof Error
          ? cause.message
          : 'Could not generate a tournament code.';
    } finally {
      running = false;
    }
  }

  async function copyCode(match: TournamentMatchView) {
    if (!match.code) return;
    try {
      await navigator.clipboard.writeText(match.code);
      copied = match.id;
    } catch {
      error =
        'Clipboard access was blocked. Select the code below and copy it manually.';
    }
  }

  async function retry(match: TournamentMatchView) {
    running = true;
    error = '';
    try {
      const response = await fetch(
        `${endpoint}/${encodeURIComponent(match.id)}/retry`,
        { method: 'POST' },
      );
      if (!response.ok) throw new Error('Could not retry this import.');
      await refresh();
    } catch (cause) {
      error =
        cause instanceof Error ? cause.message : 'Could not retry this import.';
    } finally {
      running = false;
    }
  }
</script>

<section
  class="tournament-panel"
  aria-label="Riot tournament lobbies"
  aria-busy={running}
>
  <div class="tournament-panel__heading">
    <div>
      <h3>Tournament lobby</h3>
      <p>{availability?.message ?? 'Loading tournament availability…'}</p>
    </div>
    {#if canCreate}
      <button
        type="button"
        class="ui-button ui-button--primary"
        onclick={generate}
        disabled={running || !availability?.enabled || region !== 'na'}
      >
        {running
          ? 'Working…'
          : availability?.mode === 'stub'
            ? 'Generate test code'
            : matches.length
              ? 'Generate new game code'
              : 'Generate tournament code'}
      </button>
    {/if}
  </div>
  {#if canCreate && region !== 'na'}
    <Notice tone="warning"
      >Tournament lobbies currently support NA. Select NA in the draft to
      continue.</Notice
    >
  {/if}
  {#if availability?.mode === 'live'}
    <p>
      Copy the code into League’s tournament-code entry, then join the displayed
      teams. Use a new code for each game. Results import even after you close
      this page.
    </p>
  {/if}
  {#if error}<Notice tone="danger" role="alert">{error}</Notice>{/if}
  {#if matches.length}
    <p class="tournament-panel__help">
      Each code belongs to the teams selected when it was created. If you change
      the roster, generate a new code.
    </p>
    <ul class="tournament-panel__matches">
      {#each matches as match (match.id)}
        <li>
          <div class="tournament-panel__heading">
            <strong>{match.teams.join(' vs ') || 'New lobby'}</strong>
            <span role="status">{statusLabels[match.status]}</span>
          </div>
          {#if match.code}
            <div class="tournament-panel__code">
              <input
                aria-label={match.mode === 'stub'
                  ? 'Test tournament code'
                  : 'Tournament code'}
                readonly
                value={match.code}
              />
              <button
                type="button"
                class="ui-button ui-button--secondary"
                onclick={() => copyCode(match)}
              >
                {copied === match.id
                  ? 'Copied!'
                  : match.mode === 'stub'
                    ? 'Copy test code'
                    : 'Copy code'}
              </button>
            </div>
          {/if}
          {#if match.message}<p role="status">{match.message}</p>{/if}
          {#if match.gameSlug}
            <a
              class="ui-button ui-button--ghost"
              href={`/${encodeURIComponent(collectionId)}/dashboard/matches`}
              >View collection matches</a
            >
          {/if}
          {#if match.status === 'failed' && match.code && match.mode === 'live'}
            <button
              type="button"
              class="ui-button"
              disabled={running}
              onclick={() => retry(match)}>Retry import</button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <a href={`/${encodeURIComponent(collectionId)}/riot-matches`}
    >View recent tournament lobbies</a
  >
</section>

<style>
  .tournament-panel {
    display: grid;
    gap: 0.8rem;
    border-top: 1px solid var(--border-strong);
    margin-top: 1rem;
    padding-top: 1rem;
  }
  .tournament-panel__heading {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
  }
  h3 {
    font-weight: 700;
    font-size: 1.05rem;
  }
  p,
  .tournament-panel__help {
    font-size: 0.875rem;
    color: var(--text-muted);
  }
  .tournament-panel__matches {
    display: grid;
    gap: 1rem;
    list-style: none;
    padding: 0;
    max-height: 22rem;
    overflow-y: auto;
  }
  li {
    display: grid;
    gap: 0.5rem;
    border-top: 1px solid var(--border-strong);
    padding-top: 0.75rem;
  }
  .tournament-panel__code {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  input {
    min-width: 0;
    flex: 1 1 16rem;
    padding: 0.65rem;
    border: 1px solid var(--border-strong);
    border-radius: 0.5rem;
    font-family: monospace;
  }
</style>
