<script lang="ts">
	import { page } from '$app/stores';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { StatsPageData } from '$lib/server/stats-aggregator';
	import ChampionAnalyticsPanel from './ChampionAnalyticsPanel.svelte';
	import OverviewPanel from './OverviewPanel.svelte';
	import PlayerHighlightsPanel from './PlayerHighlightsPanel.svelte';
	import TeamPerformancePanel from './TeamPerformancePanel.svelte';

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

	const hasSignature = (signature?: string | null) =>
		Boolean(signature && signature !== '--' && signature !== 'Unknown Champion');

	type TeamSummary = StatsPageData['teamSummaries'][number];
	type TeamPerformer = TeamSummary['topPerformers'][number];
	type TeamRosterMember = NonNullable<TeamSummary['roster']>[number];

	let selectedTeamKey = $state<string | null>(null);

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
	<OverviewPanel {collectionName} {overviewMetrics} />

	<TeamPerformancePanel
		{teamSummaries}
		{showTournamentLabels}
		{selectedTeamKey}
		onSelectTeam={(key) => {
			selectedTeamKey = key;
		}}
	/>

	<ChampionAnalyticsPanel {championAnalytics} />

	<PlayerHighlightsPanel {playerHighlights} {showTournamentLabels} />
</section>