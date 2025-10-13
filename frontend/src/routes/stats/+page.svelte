<script lang="ts">
	const navSections = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'champions', label: 'Pick & Ban Analytics' },
		{ id: 'players', label: 'Player Highlights' },
		{ id: 'matches', label: 'Match Timeline' }
	];

	const overviewMetrics = [
		{ label: 'Games Played', value: '14', change: '+3', accent: 'bg-emerald-500/20 text-emerald-200' },
		{ label: 'Average Game Length', value: '31:42', change: '+0.8m', accent: 'bg-sky-500/20 text-sky-200' },
		{ label: 'Average Team KDA', value: '3.4', change: '+0.4', accent: 'bg-pink-500/20 text-pink-200' },
		{ label: 'Barons Secured / Game', value: '0.8', change: '+0.2', accent: 'bg-amber-500/20 text-amber-200' }
	];

	const teamSummaries = [
		{
			name: 'FraudBoners Forever',
			record: '4-2',
			standing: '1st',
			kda: '3.9',
			objectives: '71%',
			topPerformers: [
				{ name: 'Arker', role: 'BOT', note: '33% dmg share' },
				{ name: 'Tiewhy', role: 'SUP', note: 'Vision score 102 avg' }
			]
		},
		{
			name: 'Tree Otter Monastery',
			record: '3-3',
			standing: '2nd',
			kda: '3.4',
			objectives: '66%',
			topPerformers: [
				{ name: 'Choppsticcs', role: 'MID', note: 'Irelia KDA 9.2' },
				{ name: 'Tree Otter', role: 'JNG', note: '' }
			]
		},
		{
			name: 'TK Nation',
			record: '2-4',
			standing: '3rd',
			kda: '2.7',
			objectives: '58%',
			topPerformers: [
				{ name: 'Zekbone', role: 'TOP', note: 'Aatrox 64% win' },
				{ name: 'Pippylvr', role: 'MID', note: 'Ori KP 69%' }
			]
		},
		{
			name: 'Pippy\'s Party',
			record: '1-5',
			standing: '4th',
			kda: '2.1',
			objectives: '43%',
			topPerformers: [
				{ name: 'Teeger', role: 'BOT', note: 'Caitlyn 41% win' },
				{ name: 'Shmendrick', role: 'SUP', note: '' }
			]
		}
	];

	const championAnalytics = [
		{ champion: 'Orianna', pickRate: '39%', banRate: '21%', winRate: '57%', games: 9, primaryRole: 'Mid', hot: true },
		{ champion: 'Lee Sin', pickRate: '36%', banRate: '18%', winRate: '61%', games: 8, primaryRole: 'Jungle', hot: true },
		{ champion: 'Irelia', pickRate: '29%', banRate: '42%', winRate: '71%', games: 7, primaryRole: 'Mid', hot: true },
		{ champion: 'Aatrox', pickRate: '26%', banRate: '12%', winRate: '64%', games: 6, primaryRole: 'Top' },
		{ champion: 'Sona', pickRate: '24%', banRate: '6%', winRate: '58%', games: 6, primaryRole: 'Support' },
		{ champion: 'Caitlyn', pickRate: '21%', banRate: '4%', winRate: '41%', games: 5, primaryRole: 'Bot' }
	];

	const comboHighlights = [
		{ title: 'Most Drafted Core', detail: 'Arker + Tiewhy (Varus / Sona)', rate: '5 drafts', win: '60%' },
		{ title: 'Highest Ban Priority', detail: 'Choppsticcs\' Irelia', rate: '42% ban rate', win: null },
		{ title: 'Signature Counterpick', detail: 'Zekbone\'s Aatrox vs Choppsticc\'s Irelia', rate: '4-1 record', win: null },
		{ title: 'Fastest Finish', detail: 'Tree Otter Monastery vs TK Nation • 27:18', rate: null, win: null }
	];

	const playerHighlights = [
		{
			name: 'Arker',
			role: 'Bot',
			team: 'FraudBoners Forever',
			kda: '6.4',
			damageShare: '33%',
			csPerMin: '9.1',
			wardsPlaced: '7',
			signature: 'Zeri'
		},
		{
			name: 'Tiewhy',
			role: 'Support',
			team: 'FraudBoners Forever',
			kda: '3.8',
			damageShare: '11%',
			csPerMin: '1.5',
			wardsPlaced: '26',
			signature: 'Sona'
		},
		{
			name: 'Tree Otter',
			role: 'Jungle',
			team: 'Tree Otter Monastery',
			kda: '4.9',
			damageShare: '19%',
			csPerMin: '6.2',
			wardsPlaced: '12',
			signature: 'Lee Sin'
		},
		{
			name: 'Zekbone',
			role: 'Top',
			team: 'TK Nation',
			kda: '5.6',
			damageShare: '28%',
			csPerMin: '7.9',
			wardsPlaced: '9',
			signature: 'Aatrox'
		},
		{
			name: 'Pippylvr',
			role: 'Mid',
			team: 'TK Nation',
			kda: '4.7',
			damageShare: '26%',
			csPerMin: '8.8',
			wardsPlaced: '10',
			signature: 'Orianna'
		},
		{
			name: 'Choppsticcs',
			role: 'Mid',
			team: 'Tree Otter Monastery',
			kda: '9.2',
			damageShare: '31%',
			csPerMin: '9.4',
			wardsPlaced: '9',
			signature: 'Irelia'
		},
		{
			name: 'Teeger',
			role: 'Bot',
			team: 'Pippy\'s Party',
			kda: '2.1',
			damageShare: '21%',
			csPerMin: '8.3',
			wardsPlaced: '5',
			signature: 'Caitlyn'
		}
	];

	const matchTimeline = [
		{
			code: '#TRM-231',
			games: 'FraudBoners Forever 2 › TK Nation 1',
			result: '2-1',
			keyMoment: 'Arker closed game three with a 4-man Chain Lightning at Elder.',
			date: 'Oct 11',
			duration: '30:12 avg'
		},
		{
			code: '#TRM-229',
			games: 'Tree Otter Monastery 2 › Pippy\'s Party 0',
			result: '2-0',
			keyMoment: 'Tree Otter opened both games with level 3 Lee Sin dives top.',
			date: 'Oct 10',
			duration: '28:47 avg'
		},
		{
			code: '#TRM-225',
			games: 'TK Nation 1 › Pippy\'s Party 0',
			result: '1-0',
			keyMoment: 'Zekbone\'s Aatrox lived through a 5-man dive to swing Baron.',
			date: 'Oct 8',
			duration: '32:05'
		}
	];
</script>

<div class="mx-auto max-w-6xl px-6 py-10">
	<header class="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
		<div>
			<p class="text-sm uppercase tracking-[0.35em] text-slate-500">Tournament Analytics</p>
			<h1 class="mt-2 text-3xl font-semibold text-slate-100">Tiewhy TCS Dashboard</h1>
			<p class="mt-2 max-w-2xl text-sm text-slate-400">
				Live aggregation from parsed match reports. Use the sections below to explore macro trends,
				champion pick and ban health, standout players, and recent game results.
			</p>
		</div>
		<nav class="flex flex-wrap gap-2 text-xs font-medium">
			{#each navSections as section, index}
				<a
					href={`#${section.id}`}
					class={`rounded-md border px-3 py-1.5 transition ${
						index === 0
							? 'border-pink-500/50 bg-pink-500/20 text-pink-200'
							: 'border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
					}`}
				>
					{section.label}
				</a>
			{/each}
		</nav>
	</header>

	<section id="overview" class="mt-10 space-y-8">
		<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
			{#each overviewMetrics as metric}
				<div class={`rounded-xl border border-slate-900/70 bg-slate-900/40 p-5 shadow-[0_20px_40px_rgba(15,23,42,0.3)]`}>
					<p class="text-xs uppercase tracking-wide text-slate-500">{metric.label}</p>
					<p class="mt-3 text-2xl font-semibold text-slate-100">{metric.value}</p>
					<span class={`mt-4 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] ${metric.accent}`}>
						{metric.change}
					</span>
				</div>
			{/each}
		</div>

		<div class="rounded-xl border border-slate-900/70 bg-slate-900/30 p-6">
			<header class="flex flex-col gap-2 border-b border-slate-900/60 pb-4 md:flex-row md:items-center md:justify-between">
				<div>
					<h2 class="text-lg font-semibold text-slate-100">Team Standings Snapshot</h2>
					<p class="text-sm text-slate-500">
						Rosters pulled directly from the draft board. Update the draft to refresh these projections.
					</p>
				</div>
				<button
					type="button"
					class="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-pink-500/60 hover:text-pink-200"
				>
					Export Grid
				</button>
			</header>
			<div class="mt-4 grid gap-4 md:grid-cols-2">
				{#each teamSummaries as team}
					<div class="rounded-lg border border-slate-900/60 bg-slate-950/50 p-4">
						<div class="flex items-start justify-between">
							<div>
								<p class="text-xs uppercase tracking-widest text-slate-500">{team.standing}</p>
								<h3 class="text-xl font-semibold text-slate-100">{team.name}</h3>
								<p class="text-sm text-slate-400">Record {team.record}</p>
							</div>
							<div class="text-right text-xs text-slate-400">
								<p>KDA {team.kda}</p>
								<p>Objective Control {team.objectives}</p>
							</div>
						</div>
						<ul class="mt-4 space-y-2 text-sm text-slate-300">
							{#each team.topPerformers as performer}
								<li class="flex items-center justify-between rounded-md border border-slate-900 bg-slate-900/40 px-3 py-2">
									<div class="flex items-center gap-3">
										<span class="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] uppercase tracking-wide text-slate-400">
											{performer.role}
										</span>
										<span class="font-medium text-slate-100">{performer.name}</span>
									</div>
									<span class="text-xs text-slate-400">{performer.note}</span>
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<section id="champions" class="mt-12 space-y-8">
		<header class="flex flex-col gap-2">
			<h2 class="text-2xl font-semibold text-slate-100">Pick & Ban Champion Analytics</h2>
			<p class="max-w-3xl text-sm text-slate-400">
				Track champion health across the Tournament. These grids combine pick, ban, and win rate data from every parsed scoreboard.
			</p>
		</header>

		<div class="rounded-xl border border-slate-900/70 bg-slate-900/30">
			<div class="overflow-x-auto">
				<table class="min-w-full divide-y divide-slate-900/60 text-sm">
					<thead class="bg-slate-950/60 text-xs uppercase tracking-wide text-slate-500">
						<tr>
							<th class="px-4 py-3 text-left">Champion</th>
							<th class="px-4 py-3 text-left">Pick Rate</th>
							<th class="px-4 py-3 text-left">Ban Rate</th>
							<th class="px-4 py-3 text-left">Win Rate</th>
							<th class="px-4 py-3 text-left">Games</th>
							<th class="px-4 py-3 text-left">Main Role</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
						{#each championAnalytics as entry}
							<tr>
								<th class="px-4 py-3 text-left font-medium text-slate-200">
									<div class="flex items-center gap-3">
										<div
											class={`h-2.5 w-2.5 rounded-full ${
												entry.hot
													? 'bg-pink-400 shadow-[0_0_12px_rgba(236,72,153,0.6)]'
													: 'bg-slate-600'
											}`}
										></div>
										<span>{entry.champion}</span>
									</div>
								</th>
								<td class="px-4 py-3 text-slate-300">{entry.pickRate}</td>
								<td class="px-4 py-3 text-slate-300">{entry.banRate}</td>
								<td class="px-4 py-3 text-slate-300">{entry.winRate}</td>
								<td class="px-4 py-3 text-slate-300">{entry.games}</td>
								<td class="px-4 py-3 text-slate-400">{entry.primaryRole}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			{#each comboHighlights as combo}
				<div class="rounded-lg border border-slate-900/70 bg-slate-900/40 p-4">
					<p class="text-xs uppercase tracking-widest text-slate-500">{combo.title}</p>
					<h3 class="mt-2 text-lg font-semibold text-slate-100">{combo.detail}</h3>
					{#if combo.rate}
						<p class="mt-1 text-sm text-slate-300">{combo.rate}</p>
					{/if}
					{#if combo.win}
						<span class="mt-3 inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200">
							Win rate {combo.win}
						</span>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<section id="players" class="mt-12 space-y-6">
		<header>
			<h2 class="text-2xl font-semibold text-slate-100">Player Highlights</h2>
			<p class="text-sm text-slate-400">
				Per player rollups calculated from the parsed stat grids. Profiles link into the player's page.
			</p>
		</header>

		<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
			{#each playerHighlights as player}
				<article class="rounded-xl border border-slate-900/60 bg-slate-900/30 p-5">
					<header class="flex items-start justify-between">
						<div>
							<p class="text-xs uppercase tracking-widest text-slate-500">{player.role}</p>
							<h3 class="text-lg font-semibold text-slate-100">{player.name}</h3>
							<p class="text-sm text-slate-400">{player.team}</p>
						</div>
						<span class="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300">
							Signature • {player.signature}
						</span>
					</header>
					<dl class="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-300">
						<div>
							<dt class="text-xs uppercase tracking-wide text-slate-500">KDA</dt>
							<dd class="text-slate-100">{player.kda}</dd>
						</div>
						<div>
							<dt class="text-xs uppercase tracking-wide text-slate-500">Damage Share</dt>
							<dd>{player.damageShare}</dd>
						</div>
						<div>
							<dt class="text-xs uppercase tracking-wide text-slate-500">CS / Min</dt>
							<dd>{player.csPerMin}</dd>
						</div>
						<div>
							<dt class="text-xs uppercase tracking-wide text-slate-500">Wards Placed</dt>
							<dd>{player.wardsPlaced}</dd>
						</div>
					</dl>
					<button
						type="button"
						class="mt-4 inline-flex items-center gap-2 rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-pink-500/60 hover:text-pink-200"
					>
						View profile
					</button>
				</article>
			{/each}
		</div>
	</section>

	<section id="matches" class="mt-12 space-y-6">
		<header>
			<h2 class="text-2xl font-semibold text-slate-100">Match Timeline</h2>
			<p class="text-sm text-slate-400">
				Recent games ingested by the OCR pipeline. Clicking a match will eventually deep link into a game-level breakdown.
			</p>
		</header>

		<div class="space-y-4">
			{#each matchTimeline as match}
				<div class="rounded-xl border border-slate-900/60 bg-slate-900/30 px-5 py-4">
					<div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
						<div>
							<p class="text-xs uppercase tracking-wide text-slate-500">{match.code}</p>
							<h3 class="text-lg font-semibold text-slate-100">{match.games}</h3>
							<p class="text-sm text-slate-400">{match.keyMoment}</p>
						</div>
						<div class="flex flex-col items-start gap-1 text-sm text-slate-300 md:items-end">
							<span class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200">
								Result {match.result}
							</span>
							<p>{match.date}</p>
							<p>Avg duration {match.duration}</p>
						</div>
					</div>
				</div>
			{/each}
		</div>
	</section>
</div>
