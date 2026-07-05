<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import ChampionAutocomplete from './ChampionAutocomplete.svelte';
	import type { ChampionOption, CollectionPlayer, PlayerRow } from '../../../types';

	const props = $props<{
		player: PlayerRow | undefined;
		rowIndex: number;
		activeSearch: string | null;
		championSuggestions: ChampionOption[];
		summonerSuggestions: CollectionPlayer[];
		onOpenSearch: (id: string) => void;
		onCloseSearch: () => void;
		onUpdatePlayer: (id: string, field: keyof PlayerRow, value: string) => void;
		onPickSummoner: (id: string, suggestion: CollectionPlayer) => void;
	}>();

	const player = $derived(props.player);
	const rowIndex = $derived(props.rowIndex);
	const activeSearch = $derived(props.activeSearch);
	const championSuggestions = $derived(props.championSuggestions ?? []);
	const summonerSuggestions = $derived(props.summonerSuggestions ?? []);
	const onOpenSearch = $derived(props.onOpenSearch);
	const onCloseSearch = $derived(props.onCloseSearch);
	const onUpdatePlayer = $derived(props.onUpdatePlayer);
	const onPickSummoner = $derived(props.onPickSummoner);

	const summonerSearchId = $derived(player ? `summoner-${player.id}` : null);

	function pickFirstSummoner(event: KeyboardEvent) {
		if (!player || event.key !== 'Enter' || !summonerSuggestions.length) return;
		onPickSummoner(player.id, summonerSuggestions[0]);
		event.preventDefault();
	}
</script>

<div
	class="relative grid gap-3 overflow-visible rounded-md border border-zinc-800/60 bg-zinc-950/20 px-3 py-2"
	style="grid-template-columns: 34px minmax(0,1fr);"
	data-champsearch
>
	{#if player}
		<div class="text-center text-xs font-semibold text-zinc-500">
			{player.slot.toString().padStart(2, '0')}
		</div>
		<div class="flex min-w-0 items-center gap-3">
			<ChampionIcon
				champion={player.champion}
				class="h-10 w-10 shrink-0"
				imageClass="rounded-md"
				placeholderClass="text-[10px]"
			/>
			<div class="flex w-full flex-col gap-1">
				<div class="relative">
					<ChampionAutocomplete
						value={player.champion}
						placeholder="Champion"
						ariaLabel={`Champion for slot ${player.slot}`}
						listboxId={`champion-options-${player.id}`}
						suggestions={championSuggestions}
						active={activeSearch === player.id}
						listClass="scrollbar-theme absolute top-full left-0 isolate z-[3000] mt-1 max-h-60 w-[260px] overflow-auto rounded-md border border-zinc-700/80 bg-zinc-950 p-1 text-xs"
						iconClass="h-6 w-6 shrink-0"
						inputClass="ui-input h-7 w-full text-xs"
						onInput={(value) => onUpdatePlayer(player.id, 'champion', value)}
						onOpen={() => onOpenSearch(player.id)}
						onClose={onCloseSearch}
						onPick={(value) => onUpdatePlayer(player.id, 'champion', value)}
					/>
				</div>

				<input
					type="text"
					value={player.summoner}
					placeholder="Summoner"
					aria-label={`Summoner for slot ${player.slot}`}
					role="combobox"
					aria-autocomplete="list"
					aria-haspopup="listbox"
					aria-expanded={activeSearch === summonerSearchId && summonerSuggestions.length > 0}
					aria-controls={`summoner-options-${player.id}`}
					class="ui-input h-7 w-full text-xs"
					onclick={(event) => {
						event.stopPropagation();
						onOpenSearch(`summoner-${player.id}`);
					}}
					onfocus={() => onOpenSearch(`summoner-${player.id}`)}
					oninput={(event) => {
						onUpdatePlayer(player.id, 'summoner', (event.currentTarget as HTMLInputElement).value);
						onOpenSearch(`summoner-${player.id}`);
					}}
					onkeydown={pickFirstSummoner}
				/>
			</div>
		</div>

		{#if activeSearch === summonerSearchId && summonerSuggestions.length}
			<ul
				id={`summoner-options-${player.id}`}
				role="listbox"
				class="scrollbar-theme absolute top-[74px] left-14 isolate z-[3000] max-h-96 w-[280px] overflow-auto rounded-md border border-zinc-700/80 bg-zinc-950"
			>
				{#each summonerSuggestions as suggestion}
					<li role="option" aria-selected={suggestion.name === player.summoner}>
						<button
							type="button"
							class="flex w-full items-center justify-between gap-2 rounded px-2 py-1 hover:bg-zinc-800"
							onclick={() => onPickSummoner(player.id, suggestion)}
						>
							<span class="text-xs text-zinc-50">{suggestion.name}</span>
							{#if suggestion.team}
								<span class="rounded bg-zinc-900/70 px-1.5 py-0.5 text-[10px] text-zinc-300"
									>{suggestion.team}</span
								>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	{:else}
		<div class="text-center text-xs font-semibold text-zinc-500">
			{(rowIndex + 1).toString().padStart(2, '0')}
		</div>
		<div
			class="flex items-center justify-center rounded-md border border-dashed border-zinc-800/40 text-xs text-zinc-500"
		>
			Empty slot
		</div>
	{/if}
</div>
