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
	const totalGames = $derived(stats.totalGames);
	const lastUpdated = $derived(stats.lastUpdated);
	const sourceSummary = $derived(stats.sourceSummary);
	const sourceLabel = $derived(formatSourceSummary(sourceSummary));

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

	function formatSourceSummary(summary: StatsPageData['sourceSummary']): string {
		if (!summary) return '';

		const parts: string[] = [];
		if (summary.total > 0) parts.push(`${summary.total} total`);
		if (summary.pickupGames > 0) parts.push(`${summary.pickupGames} customs`);
		if (summary.tournamentGames > 0) parts.push(`${summary.tournamentGames} tournament`);

		return parts.length ? parts.join(' | ') : summary.collectionId;
	}
</script>

<section class="space-y-8">
	<Panel
		title={`${collectionName} Overview`}
		description={sourceLabel ? `Source: ${sourceLabel}` : 'Current collection summary'}
		accent="purple"
	>
		<div class="flex flex-wrap items-center gap-2 text-sm text-[var(--text-muted)]">
			{#if totalGames}
				<span class="status-chip">{totalGames} matches in scope</span>
			{/if}
			{#if lastUpdated}
				<span class="status-chip">Latest match: {lastUpdated}</span>
			{/if}
			{#if !totalGames && !lastUpdated}
				<span>Import matches to populate the overview.</span>
			{/if}
		</div>

		{#if overviewMetrics.length}
			<div class="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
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
		description="Record, economy, KDA, and top performers by team."
		accent="blue"
		bodyClass="p-0"
	>
		{#if teamSummaries.length}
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
