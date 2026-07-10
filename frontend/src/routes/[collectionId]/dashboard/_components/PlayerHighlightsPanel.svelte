<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import type { StatsPageData } from '$lib/server/stats-aggregator';
  import {
    hasSignature,
    percentWidth,
    shouldShowPlayerTeam,
  } from './dashboard-helpers';

  const props = $props<{
    playerHighlights: StatsPageData['playerHighlights'];
    showTournamentLabels: boolean;
  }>();
</script>

<Panel title="Player Highlights" accent="green" class="dashboard-panel">
  {#if props.playerHighlights.length}
    <div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {#each props.playerHighlights as player}
        <article
          class="group overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[linear-gradient(145deg,rgba(0,255,89,0.065),rgba(20,20,20,0.78)_36%,rgba(0,0,0,0.28))] p-4 shadow-[0_14px_34px_rgba(0,0,0,0.2)] transition hover:border-[rgba(0,255,89,0.34)]"
        >
          <div
            class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)_max-content]"
          >
            <PlayerAvatar
              player={player.name}
              class="row-span-2 h-14 w-14 shrink-0 border-[rgba(0,255,89,0.24)] bg-[var(--surface-panel-strong)]"
              imageClass="object-cover"
              placeholderClass="text-sm"
            />
            <h3
              class="min-w-0 self-end truncate text-xl font-semibold text-white"
            >
              {player.name}
            </h3>
            <div class="hidden self-start justify-self-end sm:block">
              {#if hasSignature(player.signature)}
                <div
                  class="flex max-w-[10rem] min-w-0 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-black/26 px-2.5 py-1.5"
                >
                  <ChampionIcon
                    champion={player.signature}
                    class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
                    imageClass="object-cover"
                    placeholderClass="text-[0.6rem]"
                    alt={`${player.signature} signature champion`}
                  />
                  <span
                    class="min-w-0 truncate text-xs font-semibold text-[var(--text-default)]"
                  >
                    {player.signature}
                  </span>
                </div>
              {/if}
            </div>
            <p
              class="min-w-0 self-center truncate text-sm text-[var(--text-muted)]"
            >
              {player.games} games | {player.winRate} win rate
            </p>
            <div class="hidden self-center justify-self-end sm:block">
              {#if shouldShowPlayerTeam(player.team, props.showTournamentLabels)}
                <span class="status-chip max-w-[10rem] min-w-0">
                  <span class="min-w-0 truncate">{player.team}</span>
                </span>
              {/if}
            </div>
          </div>

          <div class="mt-4 grid grid-cols-2 gap-2">
            <div
              class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3"
            >
              <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
                KDA
              </p>
              <p class="mt-1 text-xl font-semibold text-white">{player.kda}</p>
            </div>
            <div
              class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3"
            >
              <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
                Damage / Game
              </p>
              <p class="mt-1 text-xl font-semibold text-white">
                {player.damagePerGame}
              </p>
            </div>
            <div
              class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3"
            >
              <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
                CS / Min
              </p>
              <p class="mt-1 text-xl font-semibold text-white">
                {player.csPerMin}
              </p>
            </div>
            <div
              class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3"
            >
              <p class="text-[11px] font-semibold text-[var(--text-subtle)]">
                Wards / Game
              </p>
              <p class="mt-1 text-xl font-semibold text-white">
                {player.wardsPlaced}
              </p>
            </div>
          </div>

          <div class="mt-4">
            <div
              class="flex items-center justify-between gap-3 text-xs font-semibold"
            >
              <span class="text-[var(--text-subtle)]">Damage Share</span>
              <span class="text-white">{player.damageShare}</span>
            </div>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-black/38">
              <div
                class="h-full rounded-full bg-[linear-gradient(90deg,var(--color-success),var(--color-info))]"
                style={`width: ${percentWidth(player.damageShare)}`}
              ></div>
            </div>
          </div>

          {#if hasSignature(player.signature) || shouldShowPlayerTeam(player.team, props.showTournamentLabels)}
            <div
              class="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-black/22 p-2 sm:hidden"
            >
              {#if hasSignature(player.signature)}
                <ChampionIcon
                  champion={player.signature}
                  class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
                  imageClass="object-cover"
                  placeholderClass="text-[0.6rem]"
                  alt={`${player.signature} signature champion`}
                />
                <span
                  class="truncate text-xs font-semibold text-[var(--text-default)]"
                >
                  {player.signature}
                </span>
              {/if}
              {#if shouldShowPlayerTeam(player.team, props.showTournamentLabels)}
                <span class="status-chip max-w-full truncate"
                  >{player.team}</span
                >
              {/if}
            </div>
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <EmptyState
      title="No player highlights yet"
      description="Player data appears after your first season match imports."
    />
  {/if}
</Panel>
