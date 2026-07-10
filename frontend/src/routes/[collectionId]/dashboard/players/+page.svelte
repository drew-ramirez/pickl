<script lang="ts">
  import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import SortableGrid from '$lib/components/system/SortableGrid.svelte';
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import SpotlightCard from '$lib/components/system/SpotlightCard.svelte';
  import type { SpotlightTone } from '$lib/components/system/SpotlightCard.svelte';
  import type { PlayerDetail } from '$lib/server/stats-aggregator';
  import {
    parseKdaValue,
    parseNumberValue,
    percentToNumber,
  } from '$lib/utils/stats-format';
  import {
    buildPlayerColumns,
    formatPlayerCell,
    playerAccessors,
    type PlayerColumnKey,
  } from './columns';

  const props = $props<{
    data: {
      collectionId: string;
      players: PlayerDetail[];
      isTournamentScope: boolean;
    };
  }>();

  const players = $derived<PlayerDetail[]>(props.data?.players ?? []);
  const showTeamsColumn = $derived(Boolean(props.data?.isTournamentScope));

  const playerColumns = $derived(buildPlayerColumns(showTeamsColumn));

  const initialSort = $derived({
    key: showTeamsColumn
      ? ('games' as PlayerColumnKey)
      : ('winRate' as PlayerColumnKey),
    direction: 'desc' as const,
  });

  type PlayerSpotlight = {
    label: string;
    value: string;
    player: PlayerDetail;
    detail: string;
    tone: SpotlightTone;
  };

  const playerSpotlights = $derived.by(() => {
    const qualifiedPlayers = players.filter((player) => player.games > 5);
    const bestQualifiedPlayerBy = (score: (player: PlayerDetail) => number) =>
      qualifiedPlayers.reduce<PlayerDetail | null>((best, player) => {
        const playerScore = score(player);
        if (
          !Number.isFinite(playerScore) &&
          playerScore !== Number.POSITIVE_INFINITY
        )
          return best;
        if (!best) return player;
        return playerScore > score(best) ? player : best;
      }, null);

    const bestKda = bestQualifiedPlayerBy((player) =>
      parseKdaValue(player.kda),
    );
    const bestDamage = bestQualifiedPlayerBy((player) =>
      parseNumberValue(player.damagePerMin),
    );
    const bestCs = bestQualifiedPlayerBy((player) =>
      parseNumberValue(player.csPerMin),
    );
    const bestWinRate = bestQualifiedPlayerBy((player) =>
      percentToNumber(player.winRate),
    );
    const cards: PlayerSpotlight[] = [];

    if (bestKda) {
      cards.push({
        label: 'Best KDA',
        value: bestKda.kda,
        player: bestKda,
        detail: `${bestKda.games} games`,
        tone: 'accent',
      });
    }
    if (bestDamage) {
      cards.push({
        label: 'Top DPM',
        value: bestDamage.damagePerMin,
        player: bestDamage,
        detail: `${bestDamage.damageShare} damage share`,
        tone: 'info',
      });
    }
    if (bestCs) {
      cards.push({
        label: 'Highest CS/M',
        value: bestCs.csPerMin,
        player: bestCs,
        detail: `${bestCs.goldPerMin} GPM`,
        tone: 'warning',
      });
    }
    if (bestWinRate) {
      cards.push({
        label: 'Best WR',
        value: bestWinRate.winRate,
        player: bestWinRate,
        detail: `${bestWinRate.wins}-${bestWinRate.losses}`,
        tone: 'success',
      });
    }

    return cards;
  });
</script>

<section class="space-y-6">
  {#if players.length}
    {#if playerSpotlights.length}
      <div class="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {#each playerSpotlights as card}
          <SpotlightCard
            label={card.label}
            value={card.value}
            title={card.player.name}
            detail={card.detail}
            tone={card.tone}
          >
            {#snippet media()}
              <PlayerAvatar
                player={card.player.name}
                class="h-full w-full rounded-full border border-[rgba(205,211,248,0.18)] bg-zinc-950/70"
                imageClass="object-cover"
                placeholderClass="text-lg"
                framed={false}
              />
            {/snippet}
          </SpotlightCard>
        {/each}
      </div>
    {/if}

    <Panel>
      <SortableGrid
        rows={players}
        columns={playerColumns}
        accessors={playerAccessors}
        {initialSort}
        rowKey={(row) => row.name}
      >
        {#snippet cell({ row, column, value })}
          {#if column.key === 'name'}
            <div class="flex min-w-0 items-center gap-3">
              <PlayerAvatar
                player={row.name}
                class="h-9 w-9 shrink-0 border-zinc-700/70 bg-zinc-900"
                imageClass="object-cover"
                placeholderClass="text-[0.65rem]"
              />
              <span class="truncate text-zinc-100">{row.name}</span>
            </div>
          {:else if column.key === 'signatureChampion'}
            {#if row.signatureChampion && row.signatureChampion !== '--'}
              <div class="flex min-w-0 items-center gap-2">
                <ChampionIcon
                  champion={row.signatureChampion}
                  class="h-8 w-8 shrink-0 border-zinc-700/70 bg-zinc-900"
                  imageClass="object-cover"
                  variant="square"
                  framed={false}
                />
                <span class="truncate">{row.signatureChampion}</span>
              </div>
            {:else}
              <span>{value}</span>
            {/if}
          {:else}
            <span>{formatPlayerCell(row, column.key as PlayerColumnKey)}</span>
          {/if}
        {/snippet}
      </SortableGrid>
    </Panel>
  {:else}
    <EmptyState
      title="No player data yet"
      description="Import season-filtered matches to populate this table."
    />
  {/if}
</section>
