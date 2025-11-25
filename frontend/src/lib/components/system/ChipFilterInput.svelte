<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	type TokenKey = 'player' | 'champion' | 'team' | 'scope' | 'text';
	export type Token = { key: TokenKey; value: string };

	const props = $props<{
		tokens?: Token[];
		placeholder?: string;
		scopeOptions?: string[];
		keySuggestions?: TokenKey[];
		// valueSuggestions should be everything you want to autocomplete:
		valueSuggestions?: string[];
	}>();

	let tokens = $state<Token[]>(props.tokens ?? []);
	let inputValue = $state('');
	const dispatch = createEventDispatcher<{
		change: { tokens: Token[] };
	}>();

	const availableKeys: TokenKey[] = ['player', 'champion', 'team', 'scope'];
	const keySuggestions: TokenKey[] = props.keySuggestions ?? availableKeys;

	// global value suggestions (players / champs / teams etc.) from parent
	const valueSuggestions: string[] = (props.valueSuggestions ?? [])
		.map((v: string) => v.trim())
		.filter(Boolean);

	let showDropdown = $state(false);

	function addTokenFromInput() {
		const raw = inputValue.trim();
		if (!raw) return;

		// if they typed a full key prefix, treat it as that; otherwise text token
		const matched = availableKeys.find((k) => raw.toLowerCase().startsWith(`${k}:`));
		if (matched) {
			const v = raw.slice(matched.length + 1).trim();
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
	const activeSuggestions: string[] = $derived.by(() => {
		const raw = inputValue.trim();

		// nothing typed yet: show all keys
		if (!raw) {
			return keySuggestions.map((k: TokenKey) => `${k}:`);
		}

		// typing a key prefix (no colon yet): filter keys
		if (!raw.includes(':')) {
			const lower = raw.toLowerCase();
			return keySuggestions
				.filter((k: TokenKey) => k.startsWith(lower))
				.map((k: TokenKey) => `${k}:`);
		}

		// now we're in "key:partial" state – suggest values
		const [prefix, partial = ''] = raw.split(':', 2);
		const matchKey = keySuggestions.find((k: TokenKey) => k === prefix) ?? null;

		if (!matchKey || !valueSuggestions.length) return [];

		const lowerPartial = partial.toLowerCase();
		return valueSuggestions.filter((v: string) => v.toLowerCase().startsWith(lowerPartial));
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
		const matched = availableKeys.find((k: TokenKey) => raw.toLowerCase().startsWith(`${k}:`));

		if (matched) {
			addToken({ key: matched, value });
			inputValue = '';
		}

		showDropdown = false;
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
		class="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
		role="list"
	>
		{#each tokens as token, idx}
			<span
				class="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold text-slate-200"
				role="listitem"
			>
				<span class="text-slate-400">{token.key}:</span>
				<span>{token.value}</span>
				<button
					type="button"
					class="text-slate-500 hover:text-slate-200"
					aria-label="Remove filter"
					onclick={() => removeToken(idx)}
				>
					×
				</button>
			</span>
		{/each}

		<input
			type="text"
			class="w-full min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
			placeholder={props.placeholder ?? 'Add filter (player:, champion:, team:, scope:)'}
			bind:value={inputValue}
			onkeydown={handleKeydown}
			onfocus={() => (showDropdown = true)}
		/>
	</div>

	{#if showDropdown && activeSuggestions.length}
		<ul
			class="scrollbar-theme absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-800/70 bg-slate-950/90 p-1 text-sm text-slate-100 shadow-xl backdrop-blur"
		>
			{#each activeSuggestions as s}
				<li>
					<button
						type="button"
						class="w-full rounded-md px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800/70"
						onclick={() => applySuggestion(s)}
					>
						{s}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
