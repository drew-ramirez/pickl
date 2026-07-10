<script lang="ts">
  import ChipFilterInput, {
    type Token as FilterToken,
  } from '$lib/components/system/ChipFilterInput.svelte';
  import EmptyState from '$lib/components/system/EmptyState.svelte';
  import Panel from '$lib/components/system/Panel.svelte';
  import type { MatchOption } from '../../shared/edit-match-helpers';

  type FilterInputDetail = {
    activeKey: FilterToken['key'] | null;
    valuePartial: string;
  };

  const props = $props<{
    filters: FilterToken[];
    playerSuggestions: string[];
    teamSuggestions: string[];
    championSuggestions: string[];
    scopeSuggestions: string[];
    fromDate: string;
    toDate: string;
    suggestions: MatchOption[];
    recent: MatchOption[];
    onFilterInput: (detail: FilterInputDetail) => void;
    onFiltersChange: (tokens: FilterToken[]) => void;
    onFromDateChange: (value: string) => void;
    onToDateChange: (value: string) => void;
    onApplyDates: () => void;
    onLoad: (id: string) => void;
  }>();
</script>

<Panel
  title="Edit Matches"
  description="Search and load an existing game, then update its stats and save your edits."
>
  <div class="space-y-4">
    <label class="ui-label">
      Search filters
      <ChipFilterInput
        tokens={props.filters}
        keySuggestions={['player', 'champion', 'team', 'scope']}
        valueSuggestionsByKey={{
          player: props.playerSuggestions,
          team: props.teamSuggestions,
          champion: props.championSuggestions,
          scope: props.scopeSuggestions,
        }}
        on:inputChange={({ detail }) => props.onFilterInput(detail)}
        on:change={({ detail }) => props.onFiltersChange(detail.tokens)}
      />
    </label>

    <div class="grid gap-2 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
      <label class="ui-label" for="from-date">
        From
        <input
          id="from-date"
          type="date"
          class="ui-input"
          value={props.fromDate}
          oninput={(event) =>
            props.onFromDateChange(
              (event.currentTarget as HTMLInputElement).value,
            )}
        />
      </label>
      <label class="ui-label" for="to-date">
        To
        <input
          id="to-date"
          type="date"
          class="ui-input"
          value={props.toDate}
          oninput={(event) =>
            props.onToDateChange(
              (event.currentTarget as HTMLInputElement).value,
            )}
        />
      </label>
      <button type="button" class="ui-button" onclick={props.onApplyDates}
        >Apply dates</button
      >
    </div>

    {#if props.suggestions.length}
      <div class="space-y-2">
        <h2 class="text-sm font-semibold text-zinc-100">Suggested matches</h2>
        <ul class="grid gap-2 sm:grid-cols-2">
          {#each props.suggestions as suggestion}
            <li>
              <button
                type="button"
                class="ui-button ui-button--ghost w-full justify-between"
                onclick={() => props.onLoad(suggestion.id)}
              >
                <span class="truncate">{suggestion.label}</span>
                <span class="text-xs text-zinc-400">Load</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <div class="space-y-2">
        <h2 class="text-sm font-semibold text-zinc-100">Recent matches</h2>
        {#if props.recent.length}
          <ul class="grid gap-2 sm:grid-cols-2">
            {#each props.recent as match}
              <li>
                <button
                  type="button"
                  class="ui-button ui-button--ghost w-full justify-between"
                  onclick={() => props.onLoad(match.id)}
                >
                  <span class="truncate">{match.label}</span>
                  <span class="text-xs text-zinc-400">Load</span>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <EmptyState
            title="No recent matches"
            description="Apply filters or upload one of these match payloads to start."
          />
        {/if}
      </div>
    {/if}
  </div>
</Panel>
