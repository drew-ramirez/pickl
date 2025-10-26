<script lang="ts">
	import { page } from '$app/stores';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import type { StatsPageData } from '$lib/server/stats-aggregator';

	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: Array<{
			tournamentId: string;
			name: string;
			stages: Array<{ stageId: string; name: string; format?: string }>;
		}>;
		stats: StatsPageData;
	};

	let collectionName = data.collection.name ?? data.collection.collectionId;
	let tournaments = data.tournaments ?? [];
	let stats: StatsPageData = data.stats;
	let overviewMetrics = stats.overviewMetrics;
	let teamSummaries = stats.teamSummaries;
	let playerHighlights = stats.playerHighlights;
	let championAnalytics = stats.championAnalytics;
	let matchTimeline = stats.matchTimeline;
	let totalGames = stats.totalGames;
	let lastUpdated = stats.lastUpdated;
	let sourceSummary = stats.sourceSummary;

	$: collectionName = data.collection.name ?? data.collection.collectionId;
	$: tournaments = data.tournaments ?? [];
	$: stats = data.stats;
	$: ({
		overviewMetrics,
		teamSummaries,
		playerHighlights,
		championAnalytics,
		matchTimeline,
		totalGames,
		lastUpdated,
		sourceSummary
	} = stats);

	$: currentScope = $page.url.searchParams.get('scope') ?? 'all';
</script>

<div class="space-y-16">
	<section id="overview" class="scroll-mt-40 space-y-8">
		<header class="space-y-1">
			<h1 class="text-2xl font-semibold text-slate-100">
				{collectionName} Tournament Overview
			</h1>
			<p class="text-sm text-slate-400">
				{#if lastUpdated}
					<span class="ml-2 text-slate-500">Latest match: {lastUpdated}</span>
				{/if}
			</p>
		</header>

		{#if overviewMetrics.length}
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
				{#each overviewMetrics as metric}
					<div
						class="group relative overflow-hidden rounded-2xl border border-slate-900/70 bg-slate-900/40 p-5 shadow-[0_22px_60px_rgba(15,23,42,0.35)]"
					>
						<div
							class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.12),_transparent_55%)] opacity-80 transition group-hover:opacity-100"
						></div>
						<div class="relative flex flex-col gap-4">
							<div class="flex items-center gap-3">
								<span
									class="h-2 w-2 rounded-full bg-pink-400/80 shadow-[0_0_12px_rgba(236,72,153,0.45)]"
								></span>
								<p class="text-xs font-semibold tracking-[0.25em] text-slate-400 uppercase">
									{metric.label}
								</p>
							</div>
							<p class="text-3xl font-semibold tracking-tight text-slate-100">{metric.value}</p>
							{#if metric.change}
								<span
									class={`inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-[11px] ${metric.accent}`}
								>
									{metric.change}
								</span>
							{/if}
							{#if metric.description}
								<p class="text-xs text-slate-500">{metric.description}</p>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<p class="rounded-xl border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
				Overview metrics will populate after the first match is imported for this collection.
			</p>
		{/if}

		<div class="rounded-xl border border-slate-900/70 bg-slate-900/30 p-6">
			<header
				class="flex flex-col gap-2 border-b border-slate-900/60 pb-4 md:flex-row md:items-center md:justify-between"
			>
				<div>
					<h2 class="text-lg font-semibold text-slate-100">Team Performance Snapshot</h2>
					<p class="text-sm text-slate-500">
						Wins, gold, objective pressure, and top contributors aggregated across all parsed
						matches.
					</p>
				</div>
				<span class="rounded-md border border-slate-800 px-3 py-1.5 text-xs text-slate-400">
					{totalGames}
					{totalGames === 1 ? 'game' : 'games'}
				</span>
			</header>

			{#if teamSummaries.length}
				<div class="mt-4 grid gap-4 md:grid-cols-2">
					{#each teamSummaries as team}
						<div
							class="flex flex-col gap-4 rounded-lg border border-slate-900/60 bg-slate-950/50 p-4"
						>
							<div class="flex items-start justify-between">
								<div>
									<p class="text-xs tracking-widest text-slate-500 uppercase">
										{team.winRate} win rate
									</p>
									<h3 class="text-xl font-semibold text-slate-100">{team.name}</h3>
									<p class="text-sm text-slate-400">Record {team.record}</p>
								</div>
								<div class="text-right text-xs text-slate-400">
									<p>Team KDA {team.kda}</p>
									<p>{team.avgGold}</p>
									<p>{team.damagePerGame}</p>
								</div>
							</div>

							<div class="flex flex-wrap gap-2 text-xs text-slate-400">
								<span class="rounded-full border border-slate-800 px-2 py-1"
									>{team.towersPerGame}</span
								>
							</div>

							{#if team.topPerformers.length}
								<ul class="space-y-2 text-sm text-slate-300">
									{#each team.topPerformers as performer}
										<li class="flex items-center gap-3 rounded-lg border border-slate-900/70 bg-slate-900/35 px-3 py-2">
											<PlayerAvatar
												player={performer.name}
												class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
												placeholderClass="text-[0.65rem]"
												imageClass="object-cover"
											/>
											<div>
												<p class="font-medium text-slate-100">{performer.name}</p>
												<p class="text-xs text-slate-400">{performer.note}</p>
											</div>
										</li>
									{/each}
								</ul>
							{:else}
								<p class="text-sm text-slate-500">
									Player contributions will appear after more games.
								</p>
							{/if}
						</div>
					{/each}
				</div>
			{:else}
				<p class="mt-4 text-sm text-slate-400">
					Add more parsed matches to surface team summaries and top contributors.
				</p>
			{/if}
		</div>
	</section>

	<section id="champions" class="mt-12 scroll-mt-40 space-y-8">
		<header class="flex flex-col gap-2">
			<h2 class="text-2xl font-semibold text-slate-100">Pick & Ban Champion Analytics</h2>
			<p class="max-w-3xl text-sm text-slate-400">Real-time pick, ban, and win rate trends.</p>
		</header>

		{#if championAnalytics.length}
			<div class="rounded-xl border border-slate-900/70 bg-slate-900/30">
				<div class="overflow-x-auto">
					<table class="min-w-full divide-y divide-slate-900/60 text-sm">
						<thead class="bg-slate-950/60 text-xs tracking-wide text-slate-500 uppercase">
							<tr>
								<th class="px-4 py-3 text-left">Champion</th>
								<th class="px-4 py-3 text-left">Pick Rate</th>
								<th class="px-4 py-3 text-left">Ban Rate</th>
								<th class="px-4 py-3 text-left">Presence %</th>
								<th class="px-4 py-3 text-left">Win Rate</th>
								<th class="px-4 py-3 text-left">Games</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
							{#each championAnalytics as entry}
								<tr>
									<th class="px-4 py-3 text-left font-medium text-slate-200">
										<div class="flex items-center gap-3">
											<div
												class={`h-2.5 w-2.5 rounded-full ${entry.hot ? 'bg-pink-400 shadow-[0_0_12px_rgba(236,72,153,0.6)]' : 'bg-slate-600'}`}
											></div>
											<ChampionIcon
												champion={entry.champion}
												class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
												imageClass="object-cover"
											/>
											<span>{entry.champion}</span>
										</div>
									</th>
									<td class="px-4 py-3 text-slate-300">{entry.pickRate}</td>
									<td class="px-4 py-3 text-slate-300">{entry.banRate}</td>
									<td class="px-4 py-3 text-slate-300">{entry.presence}</td>
									<td class="px-4 py-3 text-slate-300">{entry.winRate}</td>
									<td class="px-4 py-3 text-slate-300">{entry.games}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{:else}
			<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
				No champion data yet. Parse your first match to light up this grid.
			</p>
		{/if}
	</section>

	<section id="players" class="mt-12 scroll-mt-40 space-y-6">
		<header>
			<h2 class="text-2xl font-semibold text-slate-100">Player Highlights</h2>
			<p class="text-sm text-slate-400">
				Player level rollups | KDA, contribution share, and vision control | calculated across all
				games.
			</p>
		</header>

		{#if playerHighlights.length}
			<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
				{#each playerHighlights as player}
					<article class="rounded-xl border border-slate-900/60 bg-slate-900/30 p-5">
						<header class="flex items-start gap-3">
							<PlayerAvatar
								player={player.name}
								class="h-14 w-14 shrink-0 border-slate-800/70 bg-slate-900/70"
								imageClass="object-cover"
								placeholderClass="text-sm"
							/>
							<div class="flex flex-1 flex-col gap-2">
								<div class="flex flex-wrap items-start justify-between gap-3">
									<div class="space-y-1">
										<h3 class="text-lg font-semibold text-slate-100">{player.name}</h3>
										<p class="text-xs tracking-wide text-slate-500 uppercase">
											{player.team}
										</p>
										<p class="text-sm text-slate-400">
											Games {player.games} - Win rate {player.winRate}
										</p>
									</div>
									<div
										class="flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/40 px-3 py-1 text-xs text-slate-300"
									>
										<ChampionIcon
											champion={player.signature}
											class="h-8 w-8 shrink-0 overflow-hidden rounded-full border-slate-800/60 bg-slate-900/70"
											imageClass="object-cover"
											variant="square"
											framed={false}
										/>
										<span class="uppercase tracking-wide text-slate-500">Signature</span>
										<span class="text-sm font-medium text-slate-100">{player.signature}</span>
									</div>
								</div>
							</div>
						</header>
						<dl class="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-300">
							<div>
								<dt class="text-xs tracking-wide text-slate-500 uppercase">KDA</dt>
								<dd class="text-slate-100">{player.kda}</dd>
							</div>
							<div>
								<dt class="text-xs tracking-wide text-slate-500 uppercase">Damage Share</dt>
								<dd>{player.damageShare}</dd>
							</div>
							<div>
								<dt class="text-xs tracking-wide text-slate-500 uppercase">Damage / Game</dt>
								<dd>{player.damagePerGame}</dd>
							</div>
							<div>
								<dt class="text-xs tracking-wide text-slate-500 uppercase">CS / Min</dt>
								<dd>{player.csPerMin}</dd>
							</div>
							<div>
								<dt class="text-xs tracking-wide text-slate-500 uppercase">Wards / Game</dt>
								<dd>{player.wardsPlaced}</dd>
							</div>
						</dl>
					</article>
				{/each}
			</div>
		{:else}
			<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
				Player highlight cards will unlock once at least one scoreboard has been processed.
			</p>
		{/if}
	</section>

	<section id="matches" class="mt-12 scroll-mt-40 space-y-6">
		<header>
			<h2 class="text-2xl font-semibold text-slate-100">Match Timeline</h2>
			<p class="text-sm text-slate-400">
				Chronological list of parsed games. These links will eventually deep-link into full game
				breakdowns.
			</p>
		</header>

		{#if matchTimeline.length}
			<div class="space-y-4">
				{#each matchTimeline as match}
					<div class="rounded-xl border border-slate-900/60 bg-slate-900/30 px-5 py-4">
						<div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
							<div class="space-y-1">
								<p class="text-xs tracking-wide text-slate-500 uppercase">{match.code}</p>
								<h3 class="text-lg font-semibold text-slate-100">{match.games}</h3>
								{#if match.keyMoment}
									<p class="text-sm text-slate-400">{match.keyMoment}</p>
								{/if}
							</div>
							<div class="flex flex-col items-start gap-1 text-sm text-slate-300 md:items-end">
								<span
									class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200"
								>
									Winner {match.result}
								</span>
								<p>{match.date}</p>
								<p>Game length {match.duration}</p>
							</div>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
				No matches have been added yet.
			</p>
		{/if}
	</section>
</div>
