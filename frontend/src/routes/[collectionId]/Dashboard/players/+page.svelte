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

	// ---------- one-line column template (flex leftover) ----------
	const NAME_COL = '200px'; // fixed avatar+name column
	const NUM_COL = 'minmax(84px,1fr)'; // numeric columns
	const SIG_COL = 'minmax(150px,1fr)'; // signature champ column (icon + text)

	const colTemplate = $derived(
		playerHeaders
			.map((h, i) => (i === 0 ? NAME_COL : h.key === 'signatureChampion' ? SIG_COL : NUM_COL))
			.join(' ')
	);

	const isRight = (key: PlayerSortKey) =>
		(playerHeaders.find((h) => h.key === key)?.align ?? 'left') === 'right';

	// Accessor map must be defined before the derived list to avoid SSR temporal dead-zone errors.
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

	const sortedPlayers = $derived<PlayerDetail[]>(
		[...players].sort((a, b) => comparePlayerRows(a, b, playerSort.key, playerSort.direction))
	);

	function setPlayerSort(key: PlayerSortKey) {
		if (playerSort.key === key) {
			playerSort = { ...playerSort, direction: playerSort.direction === 'desc' ? 'asc' : 'desc' };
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
		const A = playerSortAccessors[key](a);
		const B = playerSortAccessors[key](b);
		const order = direction === 'desc' ? -1 : 1;
		if (typeof A === 'string' && typeof B === 'string') return A.localeCompare(B) * order;
		return ((A as number) - (B as number)) * order;
	}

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

	// render helper for row cells
	function getCell(p: PlayerDetail, key: PlayerSortKey) {
		switch (key) {
			case 'name':
				return p.name;
			case 'teams':
				return p.teams;
			case 'games':
				return p.games;
			case 'wins':
				return p.wins;
			case 'losses':
				return p.losses;
			case 'winRate':
				return p.winRate;
			case 'kda':
				return p.kda;
			case 'averageGameTime':
				return p.averageGameTime;
			case 'csPerMin':
				return p.csPerMin;
			case 'damagePerMin':
				return p.damagePerMin;
			case 'goldPerMin':
				return p.goldPerMin;
			case 'damageShare':
				return p.damageShare;
			case 'visionScorePerGame':
				return p.visionScorePerGame;
			case 'wardsPerGame':
				return p.wardsPerGame;
			case 'signatureChampion':
				return p.signatureChampion;
		}
	}
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Player Analytics</h2>
	</header>

	{#if players.length}
		<div
			class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
		>
			<!-- vertical scroller so sticky header works -->
			<div class="scrollbar-theme max-h-[82vh] overflow-auto">
				<!-- HEADER (solid, sticky) -->
				<div
					class="sticky top-0 z-20 bg-slate-950 text-xs tracking-wide text-slate-400 uppercase"
					style={`--cols:${colTemplate}`}
				>
					<div class="grid [grid-template-columns:var(--cols)]">
						{#each playerHeaders as header, i}
							<div
								class={`px-4 py-3 ${isRight(header.key) ? 'text-right' : 'text-left'} ${header.key !== 'name' ? 'tabular-nums' : ''} ${
									i === 0 ? 'sticky left-0 z-30 bg-slate-950' : ''
								}`}
							>
								<button
									type="button"
									class={`group inline-flex w-full items-center gap-1 text-xs font-semibold tracking-tight transition
                          ${isRight(header.key) ? 'justify-end' : 'justify-start'}
                          ${playerSort.key === header.key ? 'text-slate-200' : 'hover:text-slate-200'}`}
									onclick={() => setPlayerSort(header.key)}
									title={header.tooltip}
									aria-label={`Sort by ${header.tooltip}`}
								>
									<span class="whitespace-nowrap">{header.shortLabel}</span>
									<span class="inline-flex h-2.5 w-2.5 items-center justify-center">
										<svg
											class={`h-full w-full text-slate-300 transition-all
                              ${playerSort.direction === 'desc' ? '' : 'rotate-180'}
                              ${playerSort.key === header.key ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`}
											viewBox="0 0 12 12"
											aria-hidden="true"
										>
											<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
										</svg>
									</span>
								</button>
							</div>
						{/each}
					</div>
				</div>

				<!-- ROWS -->
				<div
					class="divide-y divide-slate-900/60 bg-slate-950/30 pb-12"
					style={`--cols:${colTemplate}`}
				>
					{#each sortedPlayers as player}
						<div class="grid [grid-template-columns:var(--cols)] transition hover:bg-slate-900/40">
							<!-- sticky name column -->
							<div
								class="sticky left-0 z-10 border-r border-slate-900/70 bg-slate-950/90 px-3 py-2 text-left text-slate-200"
							>
								<div class="flex min-w-0 items-center gap-3">
									<PlayerAvatar
										player={player.name}
										class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
										imageClass="object-cover"
										placeholderClass="text-[0.65rem]"
									/>
									<span class="truncate">{player.name}</span>
								</div>
							</div>

							{#each playerHeaders.slice(1) as h}
								{#if h.key === 'signatureChampion'}
									<div class="px-4 py-2 text-left whitespace-nowrap text-slate-300">
										{#if player.signatureChampion && player.signatureChampion !== '--'}
											<div class="flex min-w-0 items-center gap-2">
												<ChampionIcon
													champion={player.signatureChampion}
													class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
													imageClass="object-cover"
													variant="square"
													framed={false}
												/>
												<span class="truncate">{player.signatureChampion}</span>
											</div>
										{:else}
											<span>{player.signatureChampion}</span>
										{/if}
									</div>
								{:else}
									<div
										class={`px-4 py-2 ${isRight(h.key) ? 'text-right' : 'text-left'} whitespace-nowrap text-slate-300 ${isRight(h.key) ? 'tabular-nums' : ''}`}
									>
										{getCell(player, h.key)}
									</div>
								{/if}
							{/each}
						</div>
					{/each}
				</div>
			</div>
		</div>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No player data yet.
		</div>
	{/if}
</section>
