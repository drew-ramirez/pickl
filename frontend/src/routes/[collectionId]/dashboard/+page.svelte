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

	const hasSignature = (signature?: string | null) =>
		Boolean(signature && signature !== '--' && signature !== 'Unknown Champion');

	const percentWidth = (value: string) => {
		const percent = Number.parseFloat(value.replace('%', ''));
		if (!Number.isFinite(percent)) return '0%';
		return `${Math.min(100, Math.max(0, percent))}%`;
	};

	type TeamSummary = StatsPageData['teamSummaries'][number];
	type TeamPerformer = TeamSummary['topPerformers'][number];
	type TeamRosterMember = NonNullable<TeamSummary['roster']>[number];

	let selectedTeamKey = $state<string | null>(null);

	const parsePercentValue = (value?: string | null) => {
		if (!value) return Number.NEGATIVE_INFINITY;
		const percent = Number.parseFloat(value.replace('%', ''));
		return Number.isFinite(percent) ? percent : Number.NEGATIVE_INFINITY;
	};

	const parseRecordValue = (value: string) => {
		const [winsRaw, lossesRaw] = value.split('-');
		const wins = Number.parseInt(winsRaw ?? '', 10);
		const losses = Number.parseInt(lossesRaw ?? '', 10);
		return {
			wins: Number.isFinite(wins) ? wins : 0,
			losses: Number.isFinite(losses) ? losses : 0
		};
	};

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

	const bestTeamBy = (teams: TeamSummary[], score: (team: TeamSummary) => number) =>
		teams.reduce<TeamSummary | null>((best, team) => {
			if (!best) return team;
			return score(team) > score(best) ? team : best;
		}, null);

	const teamSelectionKey = (team: TeamSummary) =>
		`${team.name}|${team.displayName ?? ''}|${team.shortName ?? ''}`;

	const compactMetricValue = (value?: string | null) =>
		(value ?? '--')
			.replace(
				/\s+(gold|dmg|damage|obj dmg|vision\/game|vision|wards\/game|wards|kills\/game|kills|deaths\/game|deaths|towers\/game|towers|obj\/game|dragons\/game|barons\/game)$/i,
				''
			)
			.trim();
	const metricOrDash = (value?: string | number | null) =>
		value === undefined || value === null || value === '' ? '--' : value;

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

	const rosterForTeam = (team: TeamSummary): TeamRosterMember[] =>
		team.roster?.length
			? team.roster
			: team.topPerformers.map((performer) => ({
					name: performer.name,
					games: performer.games ?? 0,
					damageShare: performer.damageShare ?? '--',
					kda: performer.kda ?? '--',
					signatureChampion: '--'
				}));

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

	const teamPerformanceHighlights = $derived.by(() => {
		const bestRecord = bestTeamBy(teamSummaries, (team) => {
			const { wins, losses } = parseRecordValue(team.record);
			return parsePercentValue(team.winRate) * 1000 + wins - losses / 10;
		});
		const bestKda = bestTeamBy(teamSummaries, (team) => parseCompactMetric(team.kda));
		const bestEconomy = bestTeamBy(teamSummaries, (team) => parseCompactMetric(team.avgGold));
		const bestObjectives = bestTeamBy(teamSummaries, (team) =>
			parseCompactMetric(team.objectiveControlPerGame ?? team.towersPerGame)
		);

		return [
			{
				label: 'Best Record',
				team: bestRecord ? teamLabel(bestRecord) : '--',
				value: bestRecord?.record ?? '--',
				detail: bestRecord ? `${bestRecord.winRate} win rate` : 'No teams'
			},
			{
				label: 'Best KDA',
				team: bestKda ? teamLabel(bestKda) : '--',
				value: bestKda?.kda ?? '--',
				detail: 'Team KDA'
			},
			{
				label: 'Best Economy',
				team: bestEconomy ? teamLabel(bestEconomy) : '--',
				value: bestEconomy ? compactMetricValue(bestEconomy.avgGold) : '--',
				detail: 'Average gold'
			},
			{
				label: 'Best Objectives',
				team: bestObjectives ? teamLabel(bestObjectives) : '--',
				value: bestObjectives
					? compactMetricValue(
							bestObjectives.objectiveControlPerGame ?? bestObjectives.towersPerGame
						)
					: '--',
				detail: bestObjectives?.objectiveControlPerGame ? 'Objective control' : 'Towers per game'
			}
		];
	});

	$effect(() => {
		if (teamSummaries.length < 3) {
			selectedTeamKey = null;
			return;
		}

		const selectedExists = teamSummaries.some((team) => teamSelectionKey(team) === selectedTeamKey);
		if (!selectedExists) {
			selectedTeamKey = teamSelectionKey(teamSummaries[0]);
		}
	});

	const selectedTeam = $derived.by(() =>
		teamSummaries.length >= 3
			? (teamSummaries.find((team) => teamSelectionKey(team) === selectedTeamKey) ??
				teamSummaries[0])
			: null
	);

	const teamPerformanceDescription = $derived(
		teamSummaries.length === 2
			? 'How Blue and Red side perform in the current inhouse season.'
			: 'Compact leaderboard with selected-team roster detail.'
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
				<div class="space-y-4">
					<div
						class="grid gap-px overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--border-default)] sm:grid-cols-2 xl:grid-cols-4"
					>
						{#each teamPerformanceHighlights as highlight}
							<div class="bg-black/24 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">{highlight.label}</p>
								<div class="mt-1 flex min-w-0 items-baseline justify-between gap-3">
									<p class="truncate text-sm font-semibold text-white">{highlight.team}</p>
									<p class="shrink-0 text-sm font-semibold text-[var(--color-info)]">
										{highlight.value}
									</p>
								</div>
								<p class="mt-1 truncate text-xs text-[var(--text-muted)]">{highlight.detail}</p>
							</div>
						{/each}
					</div>

					<div
						class="hidden overflow-x-auto rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-card)] md:block"
					>
						<table class="ui-table min-w-[980px]">
							<thead>
								<tr>
									<th class="w-14">Rank</th>
									<th>Team</th>
									<th class="w-20">Record</th>
									<th class="w-24">Win Rate</th>
									<th class="w-16">KDA</th>
									<th class="w-20">Gold</th>
									<th class="w-24">Damage</th>
									<th class="w-24">Objectives</th>
									<th>MVP</th>
								</tr>
							</thead>
							<tbody>
								{#each teamSummaries as team, index}
									{@const impact = team.topPerformers[0]}
									{@const selected =
										selectedTeam && teamSelectionKey(selectedTeam) === teamSelectionKey(team)}
									<tr class="h-16 transition hover:bg-[rgba(19,165,255,0.045)]">
										<td class="w-14 text-[var(--text-subtle)]">#{index + 1}</td>
										<th class="font-semibold text-white" style="padding:0">
											<button
												type="button"
												class={`flex h-16 w-full min-w-0 cursor-pointer items-center px-4 text-left font-semibold transition hover:bg-[rgba(19,165,255,0.08)] hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)] ${
													selected
														? 'bg-[rgba(19,165,255,0.11)] text-[var(--color-info)]'
														: 'text-white'
												}`}
												aria-pressed={selected}
												aria-label={`Show MVP details for ${teamLabel(team)}`}
												onclick={() => (selectedTeamKey = teamSelectionKey(team))}
											>
												<span class="truncate">{teamLabel(team)}</span>
											</button>
										</th>
										<td class="w-20 font-semibold text-white">{team.record}</td>
										<td class="w-24">{team.winRate}</td>
										<td class="w-16">{team.kda}</td>
										<td class="w-20">{compactMetricValue(team.avgGold)}</td>
										<td class="w-24">{compactMetricValue(team.damagePerGame)}</td>
										<td class="w-24">
											{compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame)}
										</td>
										<td>
											{#if impact}
												<p class="min-w-0 truncate text-sm">
													<span class="font-semibold text-white">{impact.name}</span>
													<span class="text-[var(--text-muted)]">
														| {impactDamageLabel(impact)} | {impactKdaLabel(impact)}
													</span>
												</p>
											{:else}
												<span class="text-sm text-[var(--text-muted)]">No MVP yet</span>
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>

					<div class="grid gap-3 md:hidden">
						{#each teamSummaries as team, index}
							{@const impact = team.topPerformers[0]}
							{@const selected =
								selectedTeam && teamSelectionKey(selectedTeam) === teamSelectionKey(team)}
							<section
								class={`rounded-[8px] border bg-[var(--surface-card)] p-3 ${
									selected ? 'border-[rgba(19,165,255,0.38)]' : 'border-[var(--border-default)]'
								}`}
								aria-labelledby={`team-performance-${index}`}
							>
								<div class="flex min-w-0 items-start justify-between gap-3">
									<div class="min-w-0">
										<p class="text-xs font-semibold text-[var(--text-subtle)]">#{index + 1}</p>
										<h3 id={`team-performance-${index}`} class="mt-0.5">
											<button
												type="button"
												class={`max-w-full truncate rounded-[4px] text-left text-base font-semibold hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
													selected ? 'text-[var(--color-info)]' : 'text-white'
												}`}
												aria-pressed={selected}
												aria-label={`Show MVP details for ${teamLabel(team)}`}
												onclick={() => (selectedTeamKey = teamSelectionKey(team))}
											>
												{teamLabel(team)}
											</button>
										</h3>
									</div>
									<div class="flex shrink-0 flex-col items-end gap-1">
										<span class="status-chip">Record {team.record}</span>
										<span class="status-chip">{team.winRate}</span>
									</div>
								</div>

								<div class="mt-3 grid grid-cols-4 gap-2 text-xs">
									<div>
										<p class="font-semibold text-[var(--text-subtle)]">KDA</p>
										<p class="mt-0.5 font-semibold text-white">{team.kda}</p>
									</div>
									<div>
										<p class="font-semibold text-[var(--text-subtle)]">Gold</p>
										<p class="mt-0.5 font-semibold text-white">
											{compactMetricValue(team.avgGold)}
										</p>
									</div>
									<div>
										<p class="font-semibold text-[var(--text-subtle)]">Damage</p>
										<p class="mt-0.5 font-semibold text-white">
											{compactMetricValue(team.damagePerGame)}
										</p>
									</div>
									<div>
										<p class="font-semibold text-[var(--text-subtle)]">Obj</p>
										<p class="mt-0.5 font-semibold text-white">
											{compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame)}
										</p>
									</div>
								</div>

								<div class="mt-3 border-t border-[var(--border-default)] pt-3">
									<p class="text-[11px] font-semibold text-[var(--text-subtle)]">MVP</p>
									{#if impact}
										<div class="mt-2 flex min-w-0 items-center gap-2">
											<PlayerAvatar
												player={impact.name}
												class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
												placeholderClass="text-[0.6rem]"
												imageClass="object-cover"
											/>
											<p class="min-w-0 truncate text-sm text-white">
												{impactLineLabel(impact)}
											</p>
										</div>
									{:else}
										<p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
									{/if}
								</div>
							</section>
						{/each}
					</div>

					{#if selectedTeam}
						{@const selectedRoster = rosterForTeam(selectedTeam)}
						<section class="rounded-[8px] bg-black/18 p-3" aria-labelledby="selected-team-roster">
							<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
								<div>
									<p class="text-[11px] font-semibold text-[var(--text-subtle)]">Selected team</p>
									<h3 id="selected-team-roster" class="mt-0.5 text-base font-semibold text-white">
										{teamLabel(selectedTeam)}
									</h3>
								</div>
								<span class="status-chip w-fit">
									{selectedTeam.winRate} WR | {selectedTeam.record}
								</span>
							</div>

							<div
								class="scrollbar-theme mt-3 max-h-[28rem] overflow-auto rounded-[6px] bg-black/16"
							>
								{#if selectedRoster.length}
									<table class="ui-table min-w-[880px] table-fixed">
										<colgroup>
											<col class="w-44" />
											<col class="w-16" />
											<col class="w-20" />
											<col class="w-16" />
											<col class="w-20" />
											<col class="w-20" />
											<col class="w-20" />
											<col class="w-20" />
											<col class="w-40" />
										</colgroup>
										<thead>
											<tr>
												<th>Player</th>
												<th>Games</th>
												<th>DMG%</th>
												<th>KDA</th>
												<th>DMG/G</th>
												<th>OBJ/G</th>
												<th>VSN/G</th>
												<th>WRD/G</th>
												<th>Signature</th>
											</tr>
										</thead>
										<tbody>
											{#each selectedRoster as member, index}
												<tr class="h-14 transition hover:bg-[rgba(19,165,255,0.045)]">
													<th class="font-semibold text-white">
														<div class="flex min-w-0 items-center gap-2">
															<span class="w-5 shrink-0 text-xs text-[var(--text-subtle)]">
																#{index + 1}
															</span>
															<PlayerAvatar
																player={member.name}
																class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
																placeholderClass="text-[0.6rem]"
																imageClass="object-cover"
															/>
															<span class="truncate text-sm">{member.name}</span>
														</div>
													</th>
													<td>{member.games || '--'}</td>
													<td class="font-semibold text-white">{member.damageShare}</td>
													<td>{member.kda}</td>
													<td>{metricOrDash(member.damagePerGame)}</td>
													<td>{metricOrDash(member.objectiveDamagePerGame)}</td>
													<td>{metricOrDash(member.visionScorePerGame)}</td>
													<td>{metricOrDash(member.wardsPerGame)}</td>
													<td>
														{#if hasSignature(member.signatureChampion)}
															<div class="flex min-w-0 items-center gap-2">
																<ChampionIcon
																	champion={member.signatureChampion}
																	class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
																	imageClass="object-cover"
																	placeholderClass="text-[0.6rem]"
																	alt={`${member.signatureChampion} signature champion`}
																/>
																<span
																	class="truncate text-sm font-semibold text-[var(--text-default)]"
																>
																	{member.signatureChampion}
																</span>
															</div>
														{:else}
															<span class="text-sm text-[var(--text-muted)]">--</span>
														{/if}
													</td>
												</tr>
											{/each}
										</tbody>
									</table>
								{:else}
									<p class="px-3 py-2 text-sm text-[var(--text-muted)]">
										Player contributions will appear after more matches.
									</p>
								{/if}
							</div>
						</section>
					{/if}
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
		description="Leading players across KDA, damage, CS, vision, and champion selection."
		accent="green"
	>
		{#if playerHighlights.length}
			<div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
				{#each playerHighlights as player}
					<article
						class="group overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[linear-gradient(145deg,rgba(0,255,89,0.065),rgba(20,20,20,0.78)_36%,rgba(0,0,0,0.28))] p-4 shadow-[0_14px_34px_rgba(0,0,0,0.2)] transition hover:border-[rgba(0,255,89,0.34)]"
					>
						<div
							class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)_max-content]"
						>
							<PlayerAvatar
								player={player.name}
								class="row-span-2 h-14 w-14 shrink-0 border-[rgba(0,255,89,0.24)] bg-[var(--surface-panel-strong)]"
								imageClass="object-cover"
								placeholderClass="text-sm"
							/>
							<h3 class="min-w-0 self-end truncate text-xl font-semibold text-white">
								{player.name}
							</h3>
							<div class="hidden self-start justify-self-end sm:block">
								{#if hasSignature(player.signature)}
									<div
										class="flex min-w-0 max-w-[10rem] items-center gap-2 rounded-full border border-[var(--border-strong)] bg-black/26 px-2.5 py-1.5"
									>
										<ChampionIcon
											champion={player.signature}
											class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
											imageClass="object-cover"
											placeholderClass="text-[0.6rem]"
											alt={`${player.signature} signature champion`}
										/>
										<span class="min-w-0 truncate text-xs font-semibold text-[var(--text-default)]">
											{player.signature}
										</span>
									</div>
								{/if}
							</div>
							<p class="min-w-0 self-center truncate text-sm text-[var(--text-muted)]">
								{player.games} games | {player.winRate} win rate
							</p>
							<div class="hidden self-center justify-self-end sm:block">
								{#if shouldShowPlayerTeam(player.team)}
									<span class="status-chip min-w-0 max-w-[10rem]">
										<span class="min-w-0 truncate">{player.team}</span>
									</span>
								{/if}
							</div>
						</div>

						<div class="mt-4 grid grid-cols-2 gap-2">
							<div class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">KDA</p>
								<p class="mt-1 text-xl font-semibold text-white">{player.kda}</p>
							</div>
							<div class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">Damage / Game</p>
								<p class="mt-1 text-xl font-semibold text-white">{player.damagePerGame}</p>
							</div>
							<div class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">CS / Min</p>
								<p class="mt-1 text-xl font-semibold text-white">{player.csPerMin}</p>
							</div>
							<div class="rounded-[6px] border border-[var(--border-default)] bg-black/28 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">Wards / Game</p>
								<p class="mt-1 text-xl font-semibold text-white">{player.wardsPlaced}</p>
							</div>
						</div>

						<div class="mt-4">
							<div class="flex items-center justify-between gap-3 text-xs font-semibold">
								<span class="text-[var(--text-subtle)]">Damage Share</span>
								<span class="text-white">{player.damageShare}</span>
							</div>
							<div class="mt-2 h-2 overflow-hidden rounded-full bg-black/38">
								<div
									class="h-full rounded-full bg-[linear-gradient(90deg,var(--color-success),var(--color-info))]"
									style={`width: ${percentWidth(player.damageShare)}`}
								></div>
							</div>
						</div>

						{#if hasSignature(player.signature) || shouldShowPlayerTeam(player.team)}
							<div
								class="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-black/22 p-2 sm:hidden"
							>
								{#if hasSignature(player.signature)}
									<ChampionIcon
										champion={player.signature}
										class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
										imageClass="object-cover"
										placeholderClass="text-[0.6rem]"
										alt={`${player.signature} signature champion`}
									/>
									<span class="truncate text-xs font-semibold text-[var(--text-default)]">
										{player.signature}
									</span>
								{/if}
								{#if shouldShowPlayerTeam(player.team)}
									<span class="status-chip max-w-full truncate">{player.team}</span>
								{/if}
							</div>
						{/if}
					</article>
				{/each}
			</div>
		{:else}
			<EmptyState
				title="No player highlights yet"
				description="Player data appears after your first season match imports."
			/>
		{/if}
	</Panel>
</section>
