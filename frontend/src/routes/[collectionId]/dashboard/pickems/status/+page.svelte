<script lang="ts">
  import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
  import PickemsStatusSection from './_components/PickemsStatusSection.svelte';
  import type { PageData } from './$types';

  type LeaderEntry = {
    label: string;
    value: number | string;
    percent?: number;
    icon?: string | null;
    subtitle?: string;
  };

  type LabeledLeaderEntry = LeaderEntry & { valueLabel?: string };
  type StatusCardConfig = {
    title: string;
    entries: LeaderEntry[];
    wide?: boolean;
  };
  type StatusSectionConfig = { cards: StatusCardConfig[] };

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);

  const status = $derived(data.status);
  const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);
  const locked = $derived(
    Boolean(autoCloseAt) && !Number.isNaN(Date.parse(autoCloseAt))
      ? Date.now() >= Date.parse(autoCloseAt)
      : false,
  );

  const formatSeconds = (value: number): string => {
    if (!Number.isFinite(value) || value <= 0) return '--';
    const minutes = Math.floor(value / 60);
    const seconds = Math.floor(value % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const toSecondsEntry = (entry: LeaderEntry): LabeledLeaderEntry => ({
    ...entry,
    valueLabel: formatSeconds(Number(entry.value)),
  });

  const mapWithLabel = (entries: LabeledLeaderEntry[]): LabeledLeaderEntry[] =>
    entries.map((entry) => ({
      ...entry,
      value: entry.valueLabel ?? entry.value,
    }));

  const statusSections = $derived<StatusSectionConfig[]>(
    status
      ? [
          {
            cards: [
              {
                title: 'Champions - Most Picked',
                entries: status.champions.mostPicked,
              },
              {
                title: 'Champions - Most Banned',
                entries: status.champions.mostBanned,
              },
              {
                title: 'Champions - Highest Winrate',
                entries: status.champions.highestWinrate,
              },
              {
                title: 'Champions - Lowest Winrate',
                entries: status.champions.lowestWinrate,
              },
              {
                title: 'Champions - Most Kills',
                entries: status.champions.mostKills,
                wide: true,
              },
            ],
          },
          {
            cards: [
              {
                title: 'Players - Highest KDA',
                entries: status.players.highestKda,
              },
              {
                title: 'Players - Most Unique Champs',
                entries: status.players.mostUniqueChamps,
              },
              {
                title: 'Players - Pentakills',
                entries: status.players.pentakills,
              },
              {
                title: 'Players - First Bloods',
                entries: status.players.firstBloods,
              },
              {
                title: 'Players - Kills (Single Game)',
                entries: status.players.killsSingle,
                wide: true,
              },
            ],
          },
          {
            cards: [
              {
                title: 'Players - Objective Damage (Single Game)',
                entries: status.players.objectiveDamageSingle,
              },
              {
                title: 'Players - Total Damage (Single Game)',
                entries: status.players.totalDamageSingle,
              },
              {
                title: 'Players - Wards Destroyed',
                entries: status.players.wardsDestroyed,
              },
              {
                title: 'Players - Assists (Single Game)',
                entries: status.players.assistsSingle,
              },
              {
                title: 'Players - Gold Earned (Single Game)',
                entries: status.players.goldSingle,
                wide: true,
              },
            ],
          },
          {
            cards: [
              {
                title: 'Teams - Unique Champs',
                entries: status.teams.uniqueChamps,
              },
              { title: 'Teams - Most Kills', entries: status.teams.mostKills },
              {
                title: 'Teams - Objectives (Barons + Dragons)',
                entries: status.teams.objectives,
              },
              { title: 'Teams - Towers', entries: status.teams.towers },
              {
                title: 'Teams - Longest Game',
                entries: mapWithLabel(
                  status.teams.longestGame.map(toSecondsEntry),
                ),
                wide: true,
              },
            ],
          },
          {
            cards: [
              {
                title: 'Teams - Shortest Game',
                entries: mapWithLabel(
                  status.teams.shortestGame.map(toSecondsEntry),
                ),
                wide: true,
              },
            ],
          },
          {
            cards: [
              { title: 'Event - Pentakills', entries: status.event.pentakills },
              { title: 'Event - Side Wins', entries: status.event.sideWins },
              {
                title: 'Event - Side Dragons',
                entries: status.event.sideDragons,
              },
              { title: 'Event - Towers', entries: status.event.towers },
              {
                title: 'Event - Longest Game',
                entries: status.event.longestGame,
                wide: true,
              },
            ],
          },
        ]
      : [],
  );
</script>

<PickemsHeader
  closeAt={autoCloseAt}
  {locked}
  isSaving={false}
  saveError={null}
/>

{#if !status}
  <p class="ui-empty-state mt-6">No status data available.</p>
{:else}
  <section class="mt-6 space-y-6">
    {#each statusSections as section}
      <PickemsStatusSection cards={section.cards} />
    {/each}
  </section>
{/if}
