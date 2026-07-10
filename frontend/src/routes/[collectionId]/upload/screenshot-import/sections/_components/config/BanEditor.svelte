<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import ChampionAutocomplete from './ChampionAutocomplete.svelte';
  import type { ChampionOption, TeamSide } from '../../../types';

  const props = $props<{
    side: TeamSide;
    rowIndex: number;
    ban: string;
    activeSearch: string | null;
    suggestions: ChampionOption[];
    onOpenSearch: (id: string) => void;
    onCloseSearch: () => void;
    onUpdateBan: (side: TeamSide, index: number, value: string) => void;
  }>();

  const side = $derived(props.side);
  const rowIndex = $derived(props.rowIndex);
  const ban = $derived(props.ban ?? '');
  const activeSearch = $derived(props.activeSearch);
  const suggestions = $derived(props.suggestions ?? []);
  const onOpenSearch = $derived(props.onOpenSearch);
  const onCloseSearch = $derived(props.onCloseSearch);
  const onUpdateBan = $derived(props.onUpdateBan);
  const searchId = $derived(`${side}-ban-${rowIndex}`);
</script>

<div class="relative" data-champsearch>
  <div
    class="flex min-h-[72px] items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-panel)] px-3 py-2"
  >
    <ChampionIcon
      champion={ban}
      class="h-8 w-8 shrink-0"
      imageClass="rounded"
      placeholderClass="text-[9px]"
    />
    <div class="relative w-full">
      <ChampionAutocomplete
        value={ban}
        placeholder={`Ban ${rowIndex + 1}`}
        ariaLabel={`${side} ban ${rowIndex + 1}`}
        listboxId={`ban-options-${side}-${rowIndex}`}
        {suggestions}
        active={activeSearch === searchId}
        inputClass="ui-input h-7 w-full text-xs"
        onInput={(value) => onUpdateBan(side, rowIndex, value)}
        onOpen={() => onOpenSearch(searchId)}
        onClose={onCloseSearch}
        onPick={(value) => onUpdateBan(side, rowIndex, value)}
      />
    </div>
  </div>
</div>
