<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { ChampionOption } from '../../../types';

  const props = $props<{
    value: string;
    placeholder: string;
    suggestions: ChampionOption[];
    active: boolean;
    ariaLabel: string;
    listboxId: string;
    inputClass?: string;
    listClass?: string;
    iconClass?: string;
    imageClass?: string;
    placeholderClass?: string;
    onInput: (value: string) => void;
    onOpen: () => void;
    onClose?: () => void;
    onPick: (value: string) => void;
  }>();

  const value = $derived(props.value ?? '');
  const placeholder = $derived(props.placeholder);
  const suggestions = $derived(props.suggestions ?? []);
  const active = $derived(props.active);
  const ariaLabel = $derived(props.ariaLabel);
  const listboxId = $derived(props.listboxId);
  const inputClass = $derived(
    props.inputClass ?? 'ui-input h-7 w-full text-xs',
  );
  const listClass = $derived(
    props.listClass ??
      'scrollbar-theme absolute right-0 isolate z-[3000] mt-1 max-h-56 w-[220px] overflow-auto rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-panel)] p-1 text-xs',
  );
  const iconClass = $derived(props.iconClass ?? 'h-5 w-5 shrink-0');
  const imageClass = $derived(props.imageClass ?? 'rounded');
  const placeholderClass = $derived(props.placeholderClass ?? 'text-[9px]');
  const onInput = $derived(props.onInput);
  const onOpen = $derived(props.onOpen);
  const onClose = $derived(props.onClose);
  const onPick = $derived(props.onPick);

  function pick(value: string) {
    onPick(value);
    onClose?.();
  }

  function pickFirst(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !suggestions.length) return;
    pick(suggestions[0].displayName);
    event.preventDefault();
  }
</script>

<input
  type="text"
  {value}
  {placeholder}
  aria-label={ariaLabel}
  role="combobox"
  aria-autocomplete="list"
  aria-haspopup="listbox"
  aria-expanded={active && suggestions.length > 0}
  aria-controls={listboxId}
  class={inputClass}
  onclick={(event) => {
    event.stopPropagation();
    onOpen();
  }}
  onfocus={onOpen}
  oninput={(event) => {
    onInput((event.currentTarget as HTMLInputElement).value);
    onOpen();
  }}
  onkeydown={pickFirst}
/>

{#if active && suggestions.length}
  <ul id={listboxId} role="listbox" class={listClass}>
    {#each suggestions as champ}
      <li role="option" aria-selected={champ.displayName === value}>
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1 hover:bg-[var(--surface-panel-strong)]"
          onclick={() => pick(champ.displayName)}
        >
          <ChampionIcon
            champion={champ.displayName}
            class={iconClass}
            {imageClass}
            {placeholderClass}
          />
          <span>{champ.displayName}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}
