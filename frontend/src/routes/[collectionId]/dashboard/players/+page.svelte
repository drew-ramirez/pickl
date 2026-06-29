<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { PlayerDetail } from '$lib/server/stats-aggregator';
	import { parseKdaValue, parseNumberValue, percentToNumber } from '$lib/utils/stats-format';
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

	type PlayerSpotlight = {
		label: string;
		value: string;
		player: PlayerDetail;
		detail: string;
		tone: 'blue' | 'green' | 'gold' | 'purple';
	};

	const cardClasses = (tone: PlayerSpotlight['tone']) => {
		if (tone === 'green') {
			return 'border-emerald-400/25 bg-[linear-gradient(135deg,rgba(0,255,89,0.1),rgba(19,165,255,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		if (tone === 'gold') {
			return 'border-yellow-300/25 bg-[linear-gradient(135deg,rgba(255,224,146,0.13),rgba(156,106,255,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		if (tone === 'purple') {
			return 'border-[rgba(156,106,255,0.3)] bg-[linear-gradient(135deg,rgba(156,106,255,0.13),rgba(19,165,255,0.035)_45%,rgba(20,20,20,0.76))]';
		}
		return 'border-sky-400/25 bg-[linear-gradient(135deg,rgba(19,165,255,0.13),rgba(156,106,255,0.035)_45%,rgba(20,20,20,0.76))]';
	};

	const playerSpotlights = $derived.by(() => {
		const qualifiedPlayers = players.filter((player) => player.games > 5);
		const bestQualifiedPlayerBy = (score: (player: PlayerDetail) => number) =>
			qualifiedPlayers.reduce<PlayerDetail | null>((best, player) => {
				const playerScore = score(player);
				if (!Number.isFinite(playerScore) && playerScore !== Number.POSITIVE_INFINITY) return best;
				if (!best) return player;
				return playerScore > score(best) ? player : best;
			}, null);

		const bestKda = bestQualifiedPlayerBy((player) => parseKdaValue(player.kda));
		const bestDamage = bestQualifiedPlayerBy((player) => parseNumberValue(player.damagePerMin));
		const bestCs = bestQualifiedPlayerBy((player) => parseNumberValue(player.csPerMin));
		const bestWinRate = bestQualifiedPlayerBy((player) => percentToNumber(player.winRate));
		const cards: PlayerSpotlight[] = [];

		if (bestKda) {
			cards.push({
				label: 'Best KDA',
				value: bestKda.kda,
				player: bestKda,
				detail: `${bestKda.games} games`,
				tone: 'purple'
			});
		}
		if (bestDamage) {
			cards.push({
				label: 'Top DPM',
				value: bestDamage.damagePerMin,
				player: bestDamage,
				detail: `${bestDamage.damageShare} damage share`,
				tone: 'blue'
			});
		}
		if (bestCs) {
			cards.push({
				label: 'Highest CS/M',
				value: bestCs.csPerMin,
				player: bestCs,
				detail: `${bestCs.goldPerMin} GPM`,
				tone: 'gold'
			});
		}
		if (bestWinRate) {
			cards.push({
				label: 'Best WR',
				value: bestWinRate.winRate,
				player: bestWinRate,
				detail: `${bestWinRate.wins}-${bestWinRate.losses}`,
				tone: 'green'
			});
		}

		return cards;
	});
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-zinc-100">Player Analytics</h2>
	</header>

	{#if players.length}
		{#if playerSpotlights.length}
			<div class="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
				{#each playerSpotlights as card}
					<article
						class={`relative min-h-[7.25rem] overflow-hidden rounded-[8px] border px-4 py-3 ${cardClasses(card.tone)}`}
					>
						<div class="relative z-10 flex min-h-[5.75rem] max-w-[calc(100%-6rem)] flex-col justify-between">
							<p class="text-xs font-bold text-[var(--color-accent-soft)] uppercase">
								{card.label}
							</p>
							<div>
								<p class="text-3xl font-semibold tracking-tight text-white">{card.value}</p>
								<p class="mt-2 truncate text-sm font-semibold text-[var(--text-default)]">
									{card.player.name}
								</p>
								<p class="mt-1 truncate text-xs text-[var(--text-muted)]">{card.detail}</p>
							</div>
						</div>
						<div class="absolute top-1/2 right-4 h-20 w-20 -translate-y-1/2 opacity-90">
							<PlayerAvatar
								player={card.player.name}
								class="h-full w-full rounded-full border border-[rgba(205,211,248,0.18)] bg-zinc-950/70"
								imageClass="object-cover"
								placeholderClass="text-lg"
								framed={false}
							/>
						</div>
					</article>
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
