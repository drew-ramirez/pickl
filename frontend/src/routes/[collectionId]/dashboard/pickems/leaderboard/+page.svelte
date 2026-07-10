<script lang="ts">
  import { page } from '$app/stores';
  import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
  import Pagination from '$lib/components/system/Pagination.svelte';
  import type { PageData } from './$types';

  type StandingEntry = NonNullable<PageData['standings']>[number];
  type LiveLeaderboardResponse = {
    standings: StandingEntry[];
    page: number;
    total: number;
    totalPages: number;
    pageSize: number;
    live: boolean;
  };

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);
  let liveData = $state<LiveLeaderboardResponse | null>(null);
  let liveRequestId = 0;

  const selectedTournament = $derived(data.selectedTournament ?? null);
  const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);
  const standings = $derived<StandingEntry[]>(
    liveData?.standings ?? data.standings ?? [],
  );
  const pageNumber = $derived(liveData?.page ?? data.page ?? 1);
  const totalPages = $derived(liveData?.totalPages ?? data.totalPages ?? 1);
  const pageSize = $derived(liveData?.pageSize ?? data.pageSize ?? 10);
  const total = $derived(liveData?.total ?? data.total ?? standings.length);
  const startRank = $derived((pageNumber - 1) * pageSize);
  const hasLive = $derived(
    liveData?.live === true ||
      standings.some((entry) => entry.liveTotalPoints !== undefined),
  );

  $effect(() => {
    const url = data.liveLeaderboardUrl;
    const requestId = ++liveRequestId;
    liveData = null;

    if (!url) return;

    void (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const payload = (await response.json()) as LiveLeaderboardResponse;
        if (requestId === liveRequestId) {
          liveData = payload;
        }
      } catch {
        if (requestId === liveRequestId) {
          liveData = null;
        }
      }
    })();
  });

  const avatarUrl = (entry: {
    userId: string;
    avatar?: string | null;
    discriminator?: string | null;
  }) => {
    if (entry.avatar) {
      return `https://cdn.discordapp.com/avatars/${entry.userId}/${entry.avatar}.png?size=64`;
    }
    const fallbackIndex =
      typeof entry.discriminator === 'string' && entry.discriminator.length
        ? Number.parseInt(entry.discriminator, 10) % 5
        : 0;
    return `https://cdn.discordapp.com/embed/avatars/${fallbackIndex}.png`;
  };

  function hrefFor(p: number): string {
    const searchParams = new URLSearchParams($page.url.search);
    searchParams.set('page', String(p));
    return `${$page.url.pathname}?${searchParams.toString()}`;
  }
</script>

<PickemsHeader
  closeAt={autoCloseAt}
  locked={false}
  isSaving={false}
  saveError={null}
/>

{#if !selectedTournament}
  <div class="ui-empty-state">
    <p class="text-lg font-semibold text-slate-100">
      Select a tournament to view standings.
    </p>
  </div>
{:else if standings.length === 0}
  <div class="ui-empty-state">
    <p class="text-lg font-semibold text-slate-100">
      No Pick'ems submissions yet.
    </p>
  </div>
{:else}
  <section class="ui-panel px-5 py-5">
    <header
      class="mb-4 flex items-center justify-between text-sm font-semibold text-zinc-400"
    >
      <span>Rankings</span>
      <div class="flex items-center gap-4 text-[11px]">
        <span>
          Showing {standings.length
            ? `${startRank + 1}-${startRank + standings.length}`
            : '0'} of
          {total}
        </span>
        <span>Points</span>
      </div>
    </header>
    <div class="space-y-3">
      {#each standings as entry, index}
        <div
          class="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3"
        >
          <div class="flex items-center gap-3">
            <span class="w-8 text-right text-sm font-semibold text-white/70"
              >{startRank + index + 1}.</span
            >
            <img
              src={avatarUrl(entry)}
              alt={`${entry.displayName}'s avatar`}
              width="40"
              height="40"
              class="h-10 w-10 rounded-full border border-white/10 object-cover"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
            />
            <div>
              <p class="text-base font-semibold text-white">
                {entry.displayName}
              </p>
              <p class="text-xs text-white/50">@{entry.username}</p>
            </div>
          </div>
          <div class="text-right">
            <p class="text-lg font-semibold text-white">
              {hasLive
                ? (entry.liveTotalPoints ?? entry.totalPoints ?? 0)
                : (entry.totalPoints ?? 0)}
            </p>
            <p class="text-xs text-white/40">pts</p>
          </div>
        </div>
      {/each}
    </div>

    {#if totalPages > 1}
      <Pagination page={pageNumber} {totalPages} {hrefFor} class="mt-6" />
    {/if}
  </section>
{/if}
