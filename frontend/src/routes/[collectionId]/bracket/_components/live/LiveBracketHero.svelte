<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import ScopeDropdown, {
    type ScopeItem,
  } from '$lib/components/layout/ScopeDropdown.svelte';
  import SettingsCog from '$lib/components/icons/SettingsCog.svelte';

  export let isCollectionAdmin = false;
  export let showTournamentSelect = false;
  export let tournaments: Array<{ tournamentId: string; name: string }> = [];
  export let currentTournamentId: string | null = null;
  export let onTournamentChange: (event: Event) => void = () => {};

  const dispatch = createEventDispatcher<{ configure: void }>();
  const emitConfigure = () => dispatch('configure');

  $: tournamentItems = [
    { type: 'group', label: 'Tournament' },
    ...tournaments.map(
      (t) =>
        ({
          type: 'option',
          value: t.tournamentId,
          label: t.name,
        }) satisfies ScopeItem,
    ),
  ] satisfies ScopeItem[];

  function selectTournament(tournamentId: string) {
    onTournamentChange({ target: { value: tournamentId } } as unknown as Event);
  }
</script>

{#if showTournamentSelect && tournaments.length}
  <div class="flex w-full justify-end">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-xs font-semibold text-[var(--color-accent)]">View</span>
      <ScopeDropdown
        label="Tournament"
        items={tournamentItems}
        value={currentTournamentId ?? ''}
        on:select={({ detail }) => selectTournament(detail.value)}
      />

      {#if isCollectionAdmin}
        <button
          type="button"
          class="ui-button gap-2"
          onclick={emitConfigure}
          aria-label="Bracket settings"
        >
          <SettingsCog class="h-3.5 w-3.5" />
          <span class="whitespace-nowrap">Settings</span>
        </button>
      {/if}
    </div>
  </div>
{/if}
