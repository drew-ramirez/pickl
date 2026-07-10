<script lang="ts">
  import { page } from '$app/stores';
  import {
    KnockoutBracket,
    PickemsHeader,
    PickemsNoticeStack,
  } from '$lib/components/pickems';
  import type { KnockoutMatchSnapshot } from '$lib/types/knockouts';
  import type { PageData } from './$types';

  const props = $props<{ data: PageData }>();
  const data = props.data;

  const selectedTournament = data.selectedTournament ?? null;
  const autoCloseAt = data.template?.autoCloseAt ?? null;
  const locked = Boolean(data.locked);
  const lockedAtLabel = autoCloseAt
    ? new Date(autoCloseAt).toLocaleString()
    : null;
  const bracket = data.bracket ?? null;
  const viewer = data.viewer ?? null;
  const viewerCanSubmit = $derived(Boolean(viewer));
  const showSignInNotice = $derived(!viewerCanSubmit);
  const loginHref = $derived(() => {
    const params = new URLSearchParams();
    if (data.collectionId) params.set('collectionId', data.collectionId);
    const redirectTarget = `${$page.url.pathname}${$page.url.search ?? ''}`;
    params.set('redirectTo', redirectTarget);
    return `/auth/discord?${params.toString()}`;
  });

  type KnockoutPick = { matchId: string; teamId: string | null };

  function picksArrayToMap(
    entries: KnockoutPick[],
  ): Record<string, string | null> {
    const map: Record<string, string | null> = {};
    for (const pick of entries) {
      map[pick.matchId] = pick.teamId ?? null;
    }
    return map;
  }

  const initialPicks = picksArrayToMap(data.knockoutPicks?.picks ?? []);

  let picks = $state<Record<string, string | null>>({ ...initialPicks });
  let baseline = $state(JSON.stringify(initialPicks));
  let isSaving = $state(false);
  let saveError = $state<string | null>(null);
  let saveStatus = $state<'idle' | 'success' | 'error'>('idle');

  const dependents = buildDependents(bracket ? bracket.matches : []);

  $effect(() => {
    // refresh from incoming data
    const fresh = picksArrayToMap(data.knockoutPicks?.picks ?? []);
    picks = fresh;
    baseline = JSON.stringify(fresh);
  });

  const dirty = $derived(JSON.stringify(picks) !== baseline);

  function buildDependents(
    matches: KnockoutMatchSnapshot[],
  ): Map<string, Set<string>> {
    const map = new Map<string, Set<string>>();
    for (const match of matches) {
      for (const slot of [match.a, match.b]) {
        if (slot && typeof slot === 'object' && 'matchId' in slot) {
          const parent = slot.matchId;
          if (!map.has(parent)) map.set(parent, new Set());
          map.get(parent)!.add(match.matchId);
        }
      }
    }
    return map;
  }

  function clearDependents(matchId: string) {
    const children = dependents.get(matchId);
    if (!children) return;
    for (const child of children) {
      if (picks[child] !== undefined) {
        const next = { ...picks };
        delete next[child];
        picks = next;
        clearDependents(child);
      }
    }
  }

  function handlePick(matchId: string, teamId: string | null) {
    const next = { ...picks, [matchId]: teamId };
    picks = next;
    clearDependents(matchId);
  }

  async function saveKnockoutPicks() {
    if (!data.collectionId || !data.selectedTournamentId || locked) return;
    isSaving = true;
    saveStatus = 'idle';
    saveError = null;
    try {
      const response = await fetch(
        `/api/collections/${data.collectionId}/pickems/knockouts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tournamentId: data.selectedTournamentId,
            stageId: bracket?.stageId ?? null,
            picks: Object.entries(picks).map(([matchId, teamId]) => ({
              matchId,
              teamId,
            })),
          }),
        },
      );
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody?.error ?? 'Failed to save picks.');
      }
      const result = (await response.json()) as {
        data?: {
          picks?: Array<{ matchId: string; teamId: string | null }>;
        } | null;
      };
      const saved = result?.data?.picks ?? [];
      const normalized = saved.reduce<Record<string, string | null>>(
        (map, pick) => {
          map[pick.matchId] = pick.teamId ?? null;
          return map;
        },
        {},
      );
      picks = normalized;
      baseline = JSON.stringify(normalized);
      saveStatus = 'success';

      setTimeout(() => {
        if (saveStatus === 'success') {
          saveStatus = 'idle';
        }
      }, 2500);
    } catch (err) {
      saveError = err instanceof Error ? err.message : 'Failed to save picks.';
      saveStatus = 'error';
    } finally {
      isSaving = false;
    }
  }
</script>

<PickemsHeader closeAt={autoCloseAt} {locked} {isSaving} {saveError} />

{#if bracket}
  <PickemsNoticeStack
    showLockedNotice={locked}
    {lockedAtLabel}
    {showSignInNotice}
  />

  <div class="space-y-4">
    <KnockoutBracket
      matches={bracket.matches}
      teams={bracket.teams}
      {picks}
      {locked}
      onPick={handlePick}
    />

    {#if !locked}
      <div
        class="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-5 py-4"
      >
        <div class="text-sm text-slate-300">
          {#if saveStatus === 'success'}
            <span class="text-emerald-300">Knockout picks saved.</span>
          {:else if saveStatus === 'error'}
            <span class="text-rose-300"
              >{saveError ?? 'Failed to save picks.'}</span
            >
          {:else}
            <span>{dirty ? 'Unsaved changes' : 'All picks saved'}</span>
          {/if}
        </div>

        {#if viewerCanSubmit}
          <button
            type="button"
            class="ui-button"
            disabled={!dirty || isSaving}
            onclick={saveKnockoutPicks}
          >
            {#if isSaving}Saving...{:else}Save Knockout Picks{/if}
          </button>
        {:else}
          <button
            type="button"
            class="ui-button"
            disabled
            title="Sign in to participate"
          >
            Sign In To Submit Picks
          </button>
        {/if}
      </div>
    {/if}
  </div>
{:else}
  <div class="ui-empty-state">
    <p class="text-xl font-semibold text-slate-100">
      Knockout bracket is not available.
    </p>
  </div>
{/if}
