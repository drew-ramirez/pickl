<script lang="ts">
  import { createEventDispatcher } from 'svelte';

  type TokenKey = 'player' | 'champion' | 'team' | 'scope' | 'text';
  export type Token = { key: TokenKey; value: string };

  const props = $props<{
    tokens?: Token[];
    placeholder?: string;
    scopeOptions?: string[];
    keySuggestions?: TokenKey[];
    valueSuggestions?: string[];
    valueSuggestionsByKey?: Partial<Record<TokenKey, string[]>>;
    // valueSuggestions should be everything you want to autocomplete:
  }>();

  let tokens = $state<Token[]>(props.tokens ?? []);
  let inputValue = $state('');
  const dispatch = createEventDispatcher<{
    change: { tokens: Token[] };
    inputChange: {
      raw: string;
      activeKey: TokenKey | null;
      valuePartial: string;
    };
  }>();

  const availableKeys: TokenKey[] = ['player', 'champion', 'team', 'scope'];
  //CRUCIAL
  const keySuggestions: TokenKey[] = $derived(
    props.keySuggestions ?? availableKeys,
  );
  const valueSuggestionsByKey = $derived(props.valueSuggestionsByKey ?? {});
  const tokenKeyLabel = (key: TokenKey) => (key === 'scope' ? 'season' : key);
  const resolveKeyAlias = (prefix: string): TokenKey | null => {
    const normalized = prefix.toLowerCase();
    if (normalized === 'season') return 'scope';
    return availableKeys.includes(normalized as TokenKey)
      ? (normalized as TokenKey)
      : null;
  };

  // global value suggestions (players / champs / teams etc.) from parent
  const valueSuggestions: string[] = $derived(
    (props.valueSuggestions ?? []).map((v: string) => v.trim()).filter(Boolean),
  );

  let showDropdown = $state(false);

  function addTokenFromInput() {
    const raw = inputValue.trim();
    if (!raw) return;

    // if they typed a full key prefix, treat it as that; otherwise text token
    const prefix = raw.split(':')[0] ?? '';
    const matched = raw.includes(':') ? resolveKeyAlias(prefix) : null;
    if (matched) {
      const v = raw.slice(prefix.length + 1).trim();
      if (v.length) addToken({ key: matched, value: v });
    } else {
      addToken({ key: 'text', value: raw });
    }
    inputValue = '';
  }

  function addToken(token: Token) {
    tokens.push(token);
    dispatch('change', { tokens });
  }

  function removeToken(idx: number) {
    tokens.splice(idx, 1);
    dispatch('change', { tokens });
    // keep suggestions visible after removals so users can continue typing
    showDropdown = true;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();

      // if we have suggestions, Enter = choose top suggestion
      if (activeSuggestions.length) {
        applySuggestion(activeSuggestions[0]);
      } else {
        // otherwise fall back to "text:" behavior
        addTokenFromInput();
      }
    }

    if (event.key === 'Backspace' && !inputValue.length && tokens.length) {
      removeToken(tokens.length - 1);
    }

    if (event.key === 'Escape') {
      showDropdown = false;
    }
  }

  // suggestions for the dropdown under the input
  const normalize = (value: string) => value.toLowerCase().trim();

  const resolveContext = (
    raw: string,
  ): { raw: string; activeKey: TokenKey | null; value: string } => {
    const trimmed = raw.trim();
    if (!trimmed.includes(':'))
      return { raw: trimmed, activeKey: null, value: '' };
    const [prefix, ...rest] = trimmed.split(':');
    const key = resolveKeyAlias(prefix);
    return { raw: trimmed, activeKey: key, value: rest.join(':').trimStart() };
  };

  const activeSuggestions: string[] = $derived.by(() => {
    const raw = inputValue.trim();

    // nothing typed yet: show all keys
    if (!raw) {
      return keySuggestions.map((k: TokenKey) => `${tokenKeyLabel(k)}:`);
    }

    // typing a key prefix (no colon yet): filter keys
    if (!raw.includes(':')) {
      const lower = raw.toLowerCase();
      return keySuggestions
        .filter((k: TokenKey) => tokenKeyLabel(k).startsWith(lower))
        .map((k: TokenKey) => `${tokenKeyLabel(k)}:`);
    }

    // now we're in "key:partial" state - suggest values
    const { activeKey: matchKey, value } = resolveContext(raw);

    if (!matchKey) return [];

    const pool = valueSuggestionsByKey?.[matchKey]?.length
      ? valueSuggestionsByKey[matchKey]!
      : valueSuggestions;

    if (!pool.length) return [];

    const lowerPartial = normalize(value);
    const starts = pool.filter((v: string) =>
      normalize(v).startsWith(lowerPartial),
    );
    const includes = pool.filter(
      (v: string) => !starts.includes(v) && normalize(v).includes(lowerPartial),
    );
    return [...starts, ...includes].slice(0, 20);
  });

  function applySuggestion(value: string) {
    if (!value) return;

    // clicked "player:" / "team:" suggestion
    if (value.endsWith(':')) {
      inputValue = value;
      showDropdown = true;
      return;
    }

    // clicked or confirmed a value suggestion, turn into a token
    const raw = inputValue.trim();
    const prefix = raw.split(':')[0] ?? '';
    const matched = raw.includes(':') ? resolveKeyAlias(prefix) : null;

    if (matched) {
      addToken({ key: matched, value });
      inputValue = '';
    }

    showDropdown = false;
  }

  function handleInput(event: Event) {
    inputValue = (event.target as HTMLInputElement)?.value ?? '';
    const context = resolveContext(inputValue);
    dispatch('inputChange', {
      raw: context.raw,
      activeKey: context.activeKey,
      valuePartial: context.value,
    });
    // reopen suggestions as soon as user types again
    showDropdown = true;
  }
</script>

<div
  class="relative w-full"
  onfocusin={() => (showDropdown = true)}
  onfocusout={(event: FocusEvent) => {
    const related = event.relatedTarget as HTMLElement | null;
    const current = event.currentTarget as HTMLElement;
    // only close when focus actually leaves the whole component
    if (!related || !current.contains(related)) {
      showDropdown = false;
    }
  }}
>
  <div
    class="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-[8px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] bg-gradient-to-b from-white/[0.035] to-[rgba(20,20,20,0.04)] px-3 py-2 focus-within:border-[var(--color-accent)]"
    role="list"
  >
    {#each tokens as token, idx (`${token.key}:${token.value}:${idx}`)}
      <span
        class="inline-flex items-center gap-1 rounded-md border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] px-2 py-1 text-xs font-semibold text-white"
        role="listitem"
      >
        <span class="text-[var(--color-accent-soft)]"
          >{tokenKeyLabel(token.key)}:</span
        >
        <span>{token.value}</span>
        <button
          type="button"
          class="text-[var(--text-subtle)] hover:text-[var(--text-default)]"
          aria-label="Remove filter"
          onclick={() => removeToken(idx)}
        >
          &times;
        </button>
      </span>
    {/each}

    <input
      type="text"
      class="w-full min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
      placeholder={props.placeholder ??
        'Add filter (player:, champion:, team:, season:)'}
      bind:value={inputValue}
      onkeydown={handleKeydown}
      onfocus={() => (showDropdown = true)}
      oninput={handleInput}
    />
  </div>

  {#if showDropdown && activeSuggestions.length}
    <ul
      class="scrollbar-theme absolute top-full right-0 left-0 z-[3000] mt-1 max-h-60 overflow-y-auto rounded-[8px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] p-1 text-sm text-white shadow-xl"
    >
      {#each activeSuggestions as s (s)}
        <li>
          <button
            type="button"
            class="w-full rounded-md px-3 py-1.5 text-left text-xs text-white/80 hover:bg-[var(--surface-accent-muted)] hover:text-white"
            onclick={() => applySuggestion(s)}
          >
            {s}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
