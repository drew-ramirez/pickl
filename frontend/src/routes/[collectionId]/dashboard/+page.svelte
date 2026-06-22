<script lang="ts">
	import { page } from '$app/stores';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import StatCard from '$lib/components/system/StatCard.svelte';
	import type { StatsPageData } from '$lib/server/stats-aggregator';

	const { data } = $props<{
		data: {
			collection: { collectionId: string; name: string };
			tournaments: Array<{
				tournamentId: string;
				name: string;
				stages: Array<{ stageId: string; name: string; format?: string }>;
			}>;
			stats: StatsPageData;
		};
	}>();

	const collectionName = $derived(data.collection.name ?? data.collection.collectionId);
	const stats: StatsPageData = $derived(data.stats);
	const overviewMetrics = $derived(stats.overviewMetrics);
	const teamSummaries = $derived(stats.teamSummaries);
	const playerHighlights = $derived(stats.playerHighlights);
	const championAnalytics = $derived(stats.championAnalytics);

	const currentScope = $derived($page.url.searchParams.get('scope') ?? 'all');
	const showTournamentLabels = $derived(
		typeof currentScope === 'string' && currentScope.startsWith('tournament:')
	);

	const teamLabel = (team: { displayName?: string; shortName?: string; name: string }) =>
		showTournamentLabels ? (team.displayName ?? team.shortName ?? team.name) : team.name;

	const shouldShowPlayerTeam = (team?: string | null) =>
		Boolean(showTournamentLabels && team && team !== 'BS' && team !== 'RS' && team !== 'Unknown');

	const metricDeltaKind = (change?: string | null) =>
		!change
			? 'neutral'
			: change.trim().startsWith('-')
				? 'down'
				: change.trim().startsWith('+')
					? 'up'
					: 'neutral';

	type StatTone = 'neutral' | 'purple' | 'blue' | 'green' | 'red' | 'gold';

	const metricTone = (label: string): StatTone => {
		const lower = label.toLowerCase();
		if (lower.includes('win') || lower.includes('pick')) return 'blue';
		if (lower.includes('kda') || lower.includes('kill')) return 'green';
		if (lower.includes('gold') || lower.includes('damage')) return 'gold';
		if (lower.includes('ban') || lower.includes('death')) return 'red';
		return 'purple';
	};

	type TeamSummary = StatsPageData['teamSummaries'][number];
	type TeamPerformer = TeamSummary['topPerformers'][number];

	const parseCompactMetric = (value?: string | null) => {
		if (!value) return Number.NEGATIVE_INFINITY;
		if (value.toLowerCase().includes('perfect')) return Number.POSITIVE_INFINITY;
		const match = value.match(/-?\d+(?:\.\d+)?\s*([kmb])?/i);
		if (!match) return Number.NEGATIVE_INFINITY;

		const [, suffix] = match;
		const parsed = Number.parseFloat(match[0]);
		if (!Number.isFinite(parsed)) return Number.NEGATIVE_INFINITY;

		const multiplier =
			suffix?.toLowerCase() === 'b'
				? 1_000_000_000
				: suffix?.toLowerCase() === 'm'
					? 1_000_000
					: suffix?.toLowerCase() === 'k'
						? 1_000
						: 1;

		return parsed * multiplier;
	};

	const compactMetricValue = (value?: string | null) =>
		(value ?? '--')
			.replace(
				/\s+(gold|dmg|damage|obj dmg|vision\/game|vision|wards\/game|wards|kills\/game|kills|deaths\/game|deaths|towers\/game|towers|obj\/game|dragons\/game|barons\/game)$/i,
				''
			)
			.trim();

	const impactDamageLabel = (performer?: TeamPerformer) => performer?.damageShare ?? '--';
	const impactKdaLabel = (performer?: TeamPerformer) =>
		performer?.kda ? `${performer.kda} KDA` : '-- KDA';
	const impactLineLabel = (performer?: TeamPerformer, includeDamageUnit = false) => {
		if (!performer) return 'No MVP yet';
		const damage = includeDamageUnit
			? `${impactDamageLabel(performer)} dmg share`
			: impactDamageLabel(performer);
		return `${performer.name} | ${damage} | ${impactKdaLabel(performer)}`;
	};

	const sideSortRank = (team: TeamSummary, index: number) => {
		const label = teamLabel(team).toLowerCase();
		if (label.includes('blue')) return 0;
		if (label.includes('red')) return 1;
		return index + 2;
	};

	const sideShortLabel = (team: TeamSummary) => {
		const label = teamLabel(team);
		const lower = label.toLowerCase();
		if (lower.includes('blue')) return 'Blue';
		if (lower.includes('red')) return 'Red';
		return team.shortName ?? label;
	};

	const leadingSide = (left: number, right: number) => {
		if (!Number.isFinite(left) || !Number.isFinite(right)) return 'Even';
		const tolerance = Math.max(0.0001, Math.max(Math.abs(left), Math.abs(right)) * 0.001);
		if (Math.abs(left - right) <= tolerance) return 'Even';
		return left > right ? 'left' : 'right';
	};

	const headToHeadTeams = $derived.by(() =>
		teamSummaries.length === 2
			? teamSummaries
					.map((team, index) => ({ team, index }))
					.sort((a, b) => sideSortRank(a.team, a.index) - sideSortRank(b.team, b.index))
					.map(({ team }) => team)
			: []
	);

	const makeComparisonCard = (label: string, left?: string | null, right?: string | null) => {
		const leftScore = parseCompactMetric(left);
		const rightScore = parseCompactMetric(right);

		return {
			label,
			left: compactMetricValue(left),
			right: compactMetricValue(right),
			leader: leadingSide(leftScore, rightScore)
		};
	};

	const sideComparisonCards = $derived.by(() => {
		const [left, right] = headToHeadTeams;
		if (!left || !right) return [];

		return [
			makeComparisonCard('KDA', left.kda, right.kda),
			makeComparisonCard('Economy', left.avgGold, right.avgGold),
			makeComparisonCard('Damage', left.damagePerGame, right.damagePerGame),
			makeComparisonCard('Towers', left.towersPerGame, right.towersPerGame),
			makeComparisonCard('First Blood', left.firstBloodRate, right.firstBloodRate),
			makeComparisonCard(
				'Objective Control',
				left.objectiveControlPerGame,
				right.objectiveControlPerGame
			)
		];
	});

	const teamPerformanceDescription = $derived(
		teamSummaries.length === 2
			? 'How Blue and Red side perform in the current inhouse scope.'
			: 'Record, economy, KDA, and top performers by team.'
	);
</script>

<section class="space-y-8">
	<Panel
		title={`${collectionName} Overview`}
		description="Current collection summary"
		accent="purple"
	>
		{#if overviewMetrics.length}
			<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
				{#each overviewMetrics as metric}
					<StatCard
						label={metric.label}
						value={metric.value}
						deltaText={metric.change}
						deltaKind={metricDeltaKind(metric.change)}
						tone={metricTone(metric.label)}
						description={metric.description}
					/>
				{/each}
			</div>
		{:else}
			<EmptyState
				class="mt-5"
				title="No overview metrics yet"
				description="Metrics will populate after match data is imported."
			/>
		{/if}
	</Panel>

	<Panel
		title="Team Performance"
		description={teamPerformanceDescription}
		accent="blue"
		bodyClass="p-5"
	>
		{#if teamSummaries.length}
			{#if teamSummaries.length === 2}
				{@const leftTeam = headToHeadTeams[0]}
				{@const rightTeam = headToHeadTeams[1]}
				{#if leftTeam && rightTeam}
					<div class="space-y-4">
						<div class="grid gap-3 md:grid-cols-2">
							<div class="rounded-[8px] bg-[rgba(19,165,255,0.055)] p-4">
								<p class="text-xs font-semibold text-[var(--color-info)]">{teamLabel(leftTeam)}</p>
								<p class="mt-2 text-2xl font-semibold tracking-tight text-white">
									{leftTeam.winRate}
								</p>
								<p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
									Record {leftTeam.record}
								</p>
							</div>
							<div class="rounded-[8px] bg-[rgba(255,0,72,0.045)] p-4 lg:text-right">
								<p class="text-xs font-semibold text-[var(--color-danger)]">
									{teamLabel(rightTeam)}
								</p>
								<p class="mt-2 text-2xl font-semibold tracking-tight text-white">
									{rightTeam.winRate}
								</p>
								<p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
									Record {rightTeam.record}
								</p>
							</div>
						</div>

						<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
							{#each sideComparisonCards as card}
								<article class="rounded-[8px] bg-black/18 p-3">
									<p class="text-[11px] font-semibold text-[var(--text-subtle)]">{card.label}</p>
									<div
										class="mt-3 grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] items-stretch gap-3"
									>
										<div
											class={`min-w-0 rounded-[6px] border-l-2 px-3 py-2 ${
												card.leader === 'left'
													? 'border-[var(--color-info)] bg-[rgba(19,165,255,0.06)]'
													: 'border-transparent bg-black/12'
											}`}
										>
											<p class="truncate text-[11px] font-semibold text-[var(--color-info)]">
												{sideShortLabel(leftTeam)}
											</p>
											<p class="mt-1 truncate text-base font-semibold text-white">{card.left}</p>
										</div>
										<div class="bg-[var(--border-default)]" aria-hidden="true"></div>
										<div
											class={`min-w-0 rounded-[6px] border-r-2 px-3 py-2 text-right ${
												card.leader === 'right'
													? 'border-[var(--color-danger)] bg-[rgba(255,0,72,0.055)]'
													: 'border-transparent bg-black/12'
											}`}
										>
											<p class="truncate text-[11px] font-semibold text-[var(--color-danger)]">
												{sideShortLabel(rightTeam)}
											</p>
											<p class="mt-1 truncate text-base font-semibold text-white">{card.right}</p>
										</div>
									</div>
								</article>
							{/each}
						</div>

						<div class="grid gap-3 md:grid-cols-2">
							{#each [leftTeam, rightTeam] as team, sideIndex}
								{@const impact = team.topPerformers[0]}
								<div class="rounded-[8px] bg-black/18 p-3">
									<p
										class={`text-[11px] font-semibold ${
											sideIndex === 0 ? 'text-[var(--color-info)]' : 'text-[var(--color-danger)]'
										}`}
									>
										{sideShortLabel(team)} MVP
									</p>
									{#if impact}
										<div class="mt-2 flex min-w-0 items-center gap-2">
											<PlayerAvatar
												player={impact.name}
												class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
												placeholderClass="text-[0.6rem]"
												imageClass="object-cover"
											/>
											<p class="min-w-0 truncate text-sm font-semibold text-white">
												{impactLineLabel(impact, true)}
											</p>
										</div>
									{:else}
										<p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/if}
			{:else}
				<div class="divide-y divide-[var(--border-default)]">
					{#each teamSummaries as team}
						<section
							class="grid gap-4 px-5 py-4 lg:grid-cols-[180px_minmax(0,1fr)_minmax(260px,340px)] lg:items-center"
						>
							<div class="min-w-0">
								<h3 class="truncate text-lg font-semibold text-white">{teamLabel(team)}</h3>
								<div class="mt-2 flex flex-wrap items-center gap-2">
									<span class="status-chip league-side-blue">{team.winRate} win rate</span>
									<span class="status-chip">Record {team.record}</span>
								</div>
							</div>

							<div class="grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
								<div class="rounded-[6px] bg-black/28 px-3 py-2">
									<p class="text-[11px] font-semibold text-white/38">Team KDA</p>
									<p class="mt-1 font-semibold text-white">{team.kda}</p>
								</div>
								<div class="rounded-[6px] bg-[rgba(255,224,146,0.07)] px-3 py-2">
									<p class="text-[11px] font-semibold text-white/38">Economy</p>
									<p class="mt-1 font-semibold text-[var(--color-warning)]">{team.avgGold}</p>
								</div>
								<div class="rounded-[6px] bg-[rgba(255,0,72,0.07)] px-3 py-2">
									<p class="text-[11px] font-semibold text-white/38">Damage</p>
									<p class="mt-1 font-semibold text-white/85">{team.damagePerGame}</p>
								</div>
								<div class="rounded-[6px] bg-black/28 px-3 py-2">
									<p class="text-[11px] font-semibold text-white/38">Objectives</p>
									<p class="mt-1 font-semibold text-white">{team.towersPerGame}</p>
								</div>
							</div>

							<div class="min-w-0">
								{#if team.topPerformers.length}
									<p class="mb-2 text-xs font-semibold text-white/42">Top performers</p>
									{#each team.topPerformers.slice(0, 4) as performer}
										<div
											class="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-[5px] px-1 py-1 transition hover:bg-white/[0.035]"
										>
											<PlayerAvatar
												player={performer.name}
												class="h-7 w-7 shrink-0 border-[rgba(156,106,255,0.32)] bg-[var(--surface-panel-strong)]"
												placeholderClass="text-[0.65rem]"
												imageClass="object-cover"
											/>
											<div class="min-w-0">
												<p class="truncate text-sm font-medium text-white">
													{performer.name}
												</p>
												<p class="truncate text-xs text-white/55">
													{performer.note}
												</p>
											</div>
										</div>
									{/each}
								{:else}
									<p class="text-sm text-[var(--text-muted)]">
										Player contributions will appear after more matches.
									</p>
								{/if}
							</div>
						</section>
					{/each}
				</div>
			{/if}
		{:else}
			<EmptyState
				title="No team summaries yet"
				description="Add more matches to show team summaries and top contributors."
			/>
		{/if}
	</Panel>

	<Panel
		title="Pick and Ban Champion Analytics"
		description="Top pick, ban, presence, and win-rate trends."
		accent="gold"
	>
		{#if championAnalytics.length}
			<div class="overflow-x-auto">
				<table class="ui-table">
					<thead>
						<tr>
							<th>Champion</th>
							<th>Pick Rate</th>
							<th>Ban Rate</th>
							<th>Presence</th>
							<th>Win Rate</th>
							<th>Games</th>
						</tr>
					</thead>
					<tbody>
						{#each championAnalytics as entry}
							<tr>
								<th class="font-medium text-[var(--text-default)]">
									<div class="flex items-center gap-3">
										<span
											class={`h-2.5 w-2.5 rounded-full ${entry.hot ? 'bg-[var(--color-info)]' : 'bg-[var(--surface-panel-strong)]'}`}
										></span>
										<ChampionIcon
											champion={entry.champion}
											class="h-9 w-9 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
											imageClass="object-cover"
										/>
										<span>{entry.champion}</span>
									</div>
								</th>
								<td>{entry.pickRate}</td>
								<td>{entry.banRate}</td>
								<td>{entry.presence}</td>
								<td>{entry.winRate}</td>
								<td>{entry.games}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState
				title="No champion data yet"
				description="Champion analytics appear after match data is available."
			/>
		{/if}
	</Panel>

	<Panel
		title="Player Highlights"
		description="Top performers across KDA, damage, CS, vision, and champion selection."
		accent="green"
	>
		{#if playerHighlights.length}
			<div class="overflow-x-auto">
				<table class="ui-table">
					<thead>
						<tr>
							<th>Player</th>
							<th>KDA</th>
							<th>Damage Share</th>
							<th>Damage / Game</th>
							<th>CS / Min</th>
							<th>Wards / Game</th>
						</tr>
					</thead>
					<tbody>
						{#each playerHighlights as player}
							<tr>
								<th class="font-medium text-[var(--text-default)]">
									<div class="flex items-center gap-3">
										<PlayerAvatar
											player={player.name}
											class="h-10 w-10 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
											imageClass="object-cover"
											placeholderClass="text-xs"
										/>
										<div class="min-w-0">
											<p class="truncate">{player.name}</p>
											{#if shouldShowPlayerTeam(player.team)}
												<p class="truncate text-xs font-normal text-[var(--text-muted)]">
													{player.team}
												</p>
											{/if}
											<p class="truncate text-xs font-normal text-[var(--text-muted)]">
												Games {player.games} | Win rate {player.winRate}
											</p>
										</div>
									</div>
								</th>
								<td>{player.kda}</td>
								<td>{player.damageShare}</td>
								<td>{player.damagePerGame}</td>
								<td>{player.csPerMin}</td>
								<td>{player.wardsPlaced}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState
				title="No player highlights yet"
				description="Player data appears after your first scoped match imports."
			/>
		{/if}
	</Panel>
</section>
