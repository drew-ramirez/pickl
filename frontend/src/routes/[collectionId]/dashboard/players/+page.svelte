<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { PlayerDetail } from '$lib/server/stats-aggregator';
	import {
		buildPlayerColumns,
		formatPlayerCell,
		playerAccessors,
		type PlayerColumnKey
	} from './columns';

	const props = $props<{
		data: { collectionId: string; players: PlayerDetail[]; isTournamentScope: boolean };
	}>();

	const players = $derived<PlayerDetail[]>(props.data?.players ?? []);
	const showTeamsColumn = $derived(Boolean(props.data?.isTournamentScope));

	const playerColumns = $derived(buildPlayerColumns(showTeamsColumn));

	const initialSort = $derived({
		key: showTeamsColumn ? ('games' as PlayerColumnKey) : ('winRate' as PlayerColumnKey),
		direction: 'desc' as const
	});
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-zinc-100">Player Analytics</h2>
	</header>

	{#if players.length}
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
