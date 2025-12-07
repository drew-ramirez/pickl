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

	function formatPercent(value: string | number | null | undefined, decimals = 1) {
		let num = typeof value === 'string' ? percentToNumber(value) : Number(value);
		if (!Number.isFinite(num)) return '--';
		if (num <= 1 && num >= 0) num = num * 100;
		return `${num.toFixed(decimals)}%`;
	}

	function formatDuration(value: string | number | null | undefined) {
		if (typeof value === 'string' && value.includes(':')) return value;
		const seconds =
			typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : durationToSeconds(String(value));
		if (!Number.isFinite(seconds) || seconds <= 0) return '--';
		const minutes = Math.floor(seconds / 60);
		const remainder = seconds % 60;
		return `${minutes}:${remainder.toString().padStart(2, '0')}`;
	}

	function formatNumber(value: string | number | null | undefined, decimals = 0) {
		const num = parseNumber(value);
		return Number.isFinite(num) ? num.toFixed(decimals) : '--';
	}

	function formatKda(value: string | number | null | undefined) {
		const num = parseKdaValue(typeof value === 'number' ? String(value) : value);
		if (!Number.isFinite(num) || num === Number.POSITIVE_INFINITY) return 'Perfect';
		return num.toFixed(1);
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
				{:else if column.key === 'winRate'}
					<span>{formatPercent(row.winRate)}</span>
				{:else if column.key === 'kda'}
					<span>{formatKda(row.kda)}</span>
				{:else if column.key === 'averageGameTime'}
					<span>{formatDuration(row.averageGameTime)}</span>
				{:else if column.key === 'csPerMin'}
					<span>{formatNumber(row.csPerMin, 1)}</span>
				{:else if column.key === 'damagePerMin'}
					<span>{formatNumber(row.damagePerMin, 0)}</span>
				{:else if column.key === 'goldPerMin'}
					<span>{formatNumber(row.goldPerMin, 0)}</span>
				{:else if column.key === 'damageShare'}
					<span>{formatPercent(row.damageShare)}</span>
				{:else if column.key === 'visionScorePerGame'}
					<span>{formatNumber(row.visionScorePerGame, 1)}</span>
				{:else if column.key === 'wardsPerGame'}
					<span>{formatNumber(row.wardsPerGame, 1)}</span>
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
