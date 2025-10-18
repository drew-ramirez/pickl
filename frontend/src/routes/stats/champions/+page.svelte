<script lang="ts">
	import type { ChampionDetail } from '$lib/server/stats-aggregator';

	export let data: { champions: ChampionDetail[] };

	const champions = data.champions;
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Champion Analytics</h2>
		<p class="text-sm text-slate-400">
			All values are generated directly from the parsed scoreboards in
			<code class="rounded bg-slate-800/60 px-1.5 py-0.5 text-xs text-slate-300">games/</code>. Drop new match
			files to refresh these numbers automatically.
		</p>
	</header>

	{#if champions.length}
		<div class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50">
			<table class="min-w-full divide-y divide-slate-900/60 text-sm">
				<thead class="bg-slate-950/60 text-xs uppercase tracking-wide text-slate-500">
					<tr>
						<th class="px-4 py-3 text-left">Champion</th>
						<th class="px-4 py-3 text-left">Picks</th>
						<th class="px-4 py-3 text-left">Bans</th>
						<th class="px-4 py-3 text-left">Presence</th>
						<th class="px-4 py-3 text-left">Wins</th>
						<th class="px-4 py-3 text-left">Losses</th>
						<th class="px-4 py-3 text-left">Win Rate</th>
						<th class="px-4 py-3 text-left">KDA</th>
						<th class="px-4 py-3 text-left">Avg Game Time</th>
						<th class="px-4 py-3 text-left">CS / Min</th>
						<th class="px-4 py-3 text-left">Damage / Min</th>
						<th class="px-4 py-3 text-left">Gold / Min</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
					{#each champions as champion}
						<tr class="hover:bg-slate-900/40 transition">
							<th class="px-4 py-3 text-left font-medium text-slate-200">{champion.champion}</th>
							<td class="px-4 py-3 text-slate-300">{champion.picks}</td>
							<td class="px-4 py-3 text-slate-300">{champion.bans}</td>
							<td class="px-4 py-3 text-slate-300">{champion.presence}</td>
							<td class="px-4 py-3 text-slate-300">{champion.wins}</td>
							<td class="px-4 py-3 text-slate-300">{champion.losses}</td>
							<td class="px-4 py-3 text-slate-300">{champion.winRate}</td>
							<td class="px-4 py-3 text-slate-300">{champion.kda}</td>
							<td class="px-4 py-3 text-slate-300">{champion.averageGameTime}</td>
							<td class="px-4 py-3 text-slate-300">{champion.csPerMin}</td>
							<td class="px-4 py-3 text-slate-300">{champion.damagePerMin}</td>
							<td class="px-4 py-3 text-slate-300">{champion.goldPerMin}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400">
			No champion data yet. Add a parsed game JSON to start building the analytics grid.
		</div>
	{/if}
</section>
