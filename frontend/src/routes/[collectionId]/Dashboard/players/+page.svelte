<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { PlayerDetail } from '$lib/server/stats-aggregator';

	type SortDirection = 'asc' | 'desc';
	type PlayerSortKey =
		| 'name'
		| 'teams'
		| 'games'
		| 'wins'
		| 'losses'
		| 'winRate'
		| 'kda'
		| 'averageGameTime'
		| 'csPerMin'
		| 'damagePerMin'
		| 'goldPerMin'
		| 'damageShare'
		| 'visionScorePerGame'
		| 'wardsPerGame'
		| 'signatureChampion';

	interface PlayerHeader {
		key: PlayerSortKey;
		shortLabel: string;
		tooltip: string;
		align?: 'left' | 'right';
	}

const props = $props<{
	data: { collectionId: string; players: PlayerDetail[]; isTournamentScope: boolean };
}>();

const players = $derived<PlayerDetail[]>(props.data?.players ?? []);
const showTeamsColumn = $derived(Boolean(props.data?.isTournamentScope));

	let playerSort = $state<{ key: PlayerSortKey; direction: SortDirection }>({
		key: 'winRate',
		direction: 'desc'
	});

	const basePlayerHeaders = [
		{ key: 'name', shortLabel: 'PLAYER', tooltip: 'Player name' },
		{ key: 'teams', shortLabel: 'TM', tooltip: 'Teams played for' },
		{ key: 'games', shortLabel: 'GMS', tooltip: 'Total games played', align: 'right' },
		{ key: 'wins', shortLabel: 'W', tooltip: 'Total wins', align: 'right' },
		{ key: 'losses', shortLabel: 'L', tooltip: 'Total losses', align: 'right' },
		{ key: 'winRate', shortLabel: 'WR%', tooltip: 'Win rate percentage', align: 'right' },
		{ key: 'kda', shortLabel: 'KDA', tooltip: 'Average kills/deaths/assists ratio', align: 'right' },
		{
			key: 'averageGameTime',
			shortLabel: 'AVG GT',
			tooltip: 'Average game length played',
			align: 'right'
		},
		{ key: 'csPerMin', shortLabel: 'CS/M', tooltip: 'Creep score per minute', align: 'right' },
		{
			key: 'damagePerMin',
			shortLabel: 'DMG/M',
			tooltip: 'Damage to champions per minute',
			align: 'right'
		},
		{ key: 'goldPerMin', shortLabel: 'G/M', tooltip: 'Gold earned per minute', align: 'right' },
		{
			key: 'damageShare',
			shortLabel: 'DMG%',
			tooltip: 'Share of team damage dealt',
			align: 'right'
		},
		{
			key: 'visionScorePerGame',
			shortLabel: 'VSN/G',
			tooltip: 'Vision score per game',
			align: 'right'
		},
		{ key: 'wardsPerGame', shortLabel: 'WRD/G', tooltip: 'Wards placed per game', align: 'right' },
		{
			key: 'signatureChampion',
			shortLabel: 'SIG',
			tooltip: 'Signature champion pick',
			align: 'left'
		}
	] satisfies PlayerHeader[];

const playerHeaders = $derived<PlayerHeader[]>(
	showTeamsColumn
		? basePlayerHeaders
		: basePlayerHeaders.filter((header) => header.key !== 'teams')
);

const sortedPlayers = $derived<PlayerDetail[]>(
	[...players].sort((a, b) => comparePlayerRows(a, b, playerSort.key, playerSort.direction))
);

	const playerSortAccessors: Record<PlayerSortKey, (row: PlayerDetail) => number | string> = {
		name: (row) => row.name.toLowerCase(),
		teams: (row) => row.teams.toLowerCase(),
		games: (row) => row.games,
		wins: (row) => row.wins,
		losses: (row) => row.losses,
		winRate: (row) => percentToNumber(row.winRate),
		kda: (row) => parseKdaValue(row.kda),
		averageGameTime: (row) => durationToSeconds(row.averageGameTime),
		csPerMin: (row) => parseNumber(row.csPerMin),
		damagePerMin: (row) => parseNumber(row.damagePerMin),
		goldPerMin: (row) => parseNumber(row.goldPerMin),
		damageShare: (row) => percentToNumber(row.damageShare),
		visionScorePerGame: (row) => parseNumber(row.visionScorePerGame),
		wardsPerGame: (row) => parseNumber(row.wardsPerGame),
		signatureChampion: (row) => row.signatureChampion.toLowerCase()
	};

	function setPlayerSort(key: PlayerSortKey) {
		if (playerSort.key === key) {
			const nextDirection: SortDirection = playerSort.direction === 'desc' ? 'asc' : 'desc';
			playerSort = { ...playerSort, direction: nextDirection };
			return;
		}

		playerSort = { key, direction: 'desc' };
	}

	$effect(() => {
		if (!showTeamsColumn && playerSort.key === 'teams') {
			playerSort = { key: 'winRate', direction: 'desc' };
		}
	});

	function comparePlayerRows(
		a: PlayerDetail,
		b: PlayerDetail,
		key: PlayerSortKey,
		direction: SortDirection
	) {
		const valueA = playerSortAccessors[key](a);
		const valueB = playerSortAccessors[key](b);
		const order = direction === 'desc' ? -1 : 1;

		if (typeof valueA === 'string' && typeof valueB === 'string') {
			return valueA.localeCompare(valueB) * order;
		}

		return ((valueA as number) - (valueB as number)) * order;
	}

	function percentToNumber(value: string | null | undefined): number {
		if (!value) return 0;
		const parsed = Number.parseFloat(value.replace('%', '').trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}

	function parseNumber(value: string | number | null | undefined): number {
		if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
		if (!value) return 0;

		const parsed = Number.parseFloat(value.replace(/,/g, '').trim());
		return Number.isFinite(parsed) ? parsed : 0;
	}

	function durationToSeconds(value: string | null | undefined): number {
		if (!value) return 0;
		const match = /^(\d+):(\d{2})$/.exec(value.trim());
		if (!match) return 0;
		const minutes = Number.parseInt(match[1], 10);
		const seconds = Number.parseInt(match[2], 10);
		return minutes * 60 + seconds;
	}

	function parseKdaValue(value: string | null | undefined): number {
		if (!value) return 0;
		if (value.toLowerCase() === 'perfect') return Number.POSITIVE_INFINITY;
		return parseNumber(value);
	}
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Player Analytics</h2>
		<p class="text-sm text-slate-400"></p>
	</header>

	{#if players.length}
		<div
			class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
		>
			<table class="min-w-full table-fixed divide-y divide-slate-900/60 text-sm">
				<thead class="bg-slate-950/60 text-xs uppercase tracking-wide text-slate-500">
					<tr>
						{#each playerHeaders as header}
							<th
								class={`px-4 py-3 ${
									header.align === 'right' ? 'text-right' : 'text-left'
								}`}
							>
								<button
									type="button"
									class={`group flex items-center gap-1 text-xs font-semibold uppercase tracking-tight transition ${
										header.align === 'right' ? 'justify-end' : 'justify-start'
									} ${
										playerSort.key === header.key
											? 'text-slate-200'
											: 'text-slate-500 hover:text-slate-300'
									}`}
									onclick={() => setPlayerSort(header.key)}
									title={header.tooltip}
									aria-label={`Sort by ${header.tooltip}`}
								>
									<span class="whitespace-nowrap">{header.shortLabel}</span>
									<span class="inline-flex h-2.5 w-2.5 items-center justify-center">
										<svg
											class={`h-full w-full text-slate-300 transition-all ${
												playerSort.direction === 'desc' ? '' : 'rotate-180'
											} ${
												playerSort.key === header.key
													? 'opacity-100'
													: 'opacity-0 group-hover:opacity-40'
											}`}
											viewBox="0 0 12 12"
											aria-hidden="true"
										>
											<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
										</svg>
									</span>
								</button>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
					{#each sortedPlayers as player}
						<tr class="transition hover:bg-slate-900/40">
							<th class="px-4 py-3 text-left font-medium text-slate-200">
								<div class="flex items-center gap-3">
									<PlayerAvatar
										player={player.name}
										class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
										imageClass="object-cover"
										placeholderClass="text-[0.65rem]"
									/>
									<span>{player.name}</span>
								</div>
							</th>
							{#if showTeamsColumn}
								<td class="px-4 py-3 text-slate-300 whitespace-nowrap">{player.teams}</td>
							{/if}
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.games}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.wins}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.losses}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.winRate}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.kda}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.averageGameTime}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.csPerMin}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.damagePerMin}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.goldPerMin}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.damageShare}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.visionScorePerGame}
							</td>
							<td class="px-4 py-3 text-right text-slate-300 whitespace-nowrap">
								{player.wardsPerGame}
							</td>
							<td class="px-4 py-3 text-slate-300 whitespace-nowrap">
								{#if player.signatureChampion && player.signatureChampion !== '--'}
									<div class="flex items-center gap-2">
										<ChampionIcon
											champion={player.signatureChampion}
											class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
											imageClass="object-cover"
											variant="square"
											framed={false}
										/>
										<span>{player.signatureChampion}</span>
									</div>
								{:else}
									<span>{player.signatureChampion}</span>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No player data yet. Add a parsed game JSON to populate this leaderboard.
		</div>
	{/if}
</section>
