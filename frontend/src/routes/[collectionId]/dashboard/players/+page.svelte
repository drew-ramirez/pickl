<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import SortableGrid from '$lib/components/system/SortableGrid.svelte';
	import type { PlayerDetail } from '$lib/server/stats-aggregator';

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

	const basePlayerHeaders = [
		{ key: 'name', shortLabel: 'PLAYER', tooltip: 'Player name' },
		{ key: 'teams', shortLabel: 'TM', tooltip: 'Teams played for' },
		{ key: 'games', shortLabel: 'GAMES', tooltip: 'Total games played', align: 'right' },
		{ key: 'wins', shortLabel: 'WIN', tooltip: 'Total wins', align: 'right' },
		{ key: 'losses', shortLabel: 'LOSS', tooltip: 'Total losses', align: 'right' },
		{ key: 'winRate', shortLabel: 'WR%', tooltip: 'Win rate percentage', align: 'right' },
		{
			key: 'kda',
			shortLabel: 'KDA',
			tooltip: 'Average kills/deaths/assists ratio',
			align: 'right'
		},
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
		{ key: 'goldPerMin', shortLabel: 'GP/M', tooltip: 'Gold earned per minute', align: 'right' },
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
			shortLabel: 'SIGNATURE',
			tooltip: 'Signature champion pick',
			align: 'left'
		}
	] satisfies PlayerHeader[];

	const playerHeaders = $derived<PlayerHeader[]>(
		showTeamsColumn ? basePlayerHeaders : basePlayerHeaders.filter((h) => h.key !== 'teams')
	);

	const playerColumns = $derived(
		playerHeaders.map((h, i) => ({
			key: h.key,
			label: h.shortLabel,
			tooltip: h.tooltip,
			align: h.align,
			width: i === 0 ? '200px' : h.key === 'signatureChampion' ? 'minmax(150px,1fr)' : 'minmax(84px,1fr)',
			sticky: i === 0
		}))
	);

	const initialSort = $derived({
		key: showTeamsColumn ? ('games' as PlayerSortKey) : ('winRate' as PlayerSortKey),
		direction: 'desc' as const
	});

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

	// small helpers
	function percentToNumber(value: string | null | undefined) {
		if (!value) return 0;
		const n = Number.parseFloat(value.replace('%', '').trim());
		return Number.isFinite(n) ? n : 0;
	}
	function parseNumber(value: string | number | null | undefined) {
		if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
		if (!value) return 0;
		const n = Number.parseFloat(String(value).replace(/,/g, '').trim());
		return Number.isFinite(n) ? n : 0;
	}
	function durationToSeconds(value: string | null | undefined) {
		if (!value) return 0;
		const m = /^(\d+):(\d{2})$/.exec(value.trim());
		return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
	}
	function parseKdaValue(value: string | null | undefined) {
		if (!value) return 0;
		if (value.toLowerCase() === 'perfect') return Number.POSITIVE_INFINITY;
		return parseNumber(value);
	}
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Player Analytics</h2>
	</header>

	{#if players.length}
		<SortableGrid
			rows={players}
			columns={playerColumns}
			accessors={playerSortAccessors}
			initialSort={initialSort}
			rowKey={(row) => row.name}
		>
			{#snippet cell({ row, column, value })}
				{#if column.key === 'name'}
					<div class="flex min-w-0 items-center gap-3">
						<PlayerAvatar
							player={row.name}
							class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
							imageClass="object-cover"
							placeholderClass="text-[0.65rem]"
						/>
						<span class="truncate">{row.name}</span>
					</div>
				{:else if column.key === 'signatureChampion'}
					{#if row.signatureChampion && row.signatureChampion !== '--'}
						<div class="flex min-w-0 items-center gap-2">
							<ChampionIcon
								champion={row.signatureChampion}
								class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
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
					<span>{value}</span>
				{/if}
			{/snippet}
		</SortableGrid>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No player data yet.
		</div>
	{/if}
</section>
