<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { PlayerDetail } from '$lib/server/stats-aggregator';

	export let data: { collectionId: string; players: PlayerDetail[] };

	const players = data.players;
</script>

<section class="space-y-6">
	<header class="space-y-2">
		<h2 class="text-2xl font-semibold text-slate-100">Player Analytics</h2>
		<p class="text-sm text-slate-400"></p>
	</header>

	{#if players.length}
		<div
			class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50"
		>
			<table class="min-w-full divide-y divide-slate-900/60 text-sm">
				<thead class="bg-slate-950/60 text-xs tracking-wide text-slate-500 uppercase">
					<tr>
						<th class="px-4 py-3 text-left">Player</th>
						<th class="px-4 py-3 text-left">Teams</th>
						<th class="px-4 py-3 text-left">Games</th>
						<th class="px-4 py-3 text-left">Wins</th>
						<th class="px-4 py-3 text-left">Losses</th>
						<th class="px-4 py-3 text-left">Win Rate</th>
						<th class="px-4 py-3 text-left">KDA</th>
						<th class="px-4 py-3 text-left">Avg Game Time</th>
						<th class="px-4 py-3 text-left">CS / Min</th>
						<th class="px-4 py-3 text-left">Damage / Min</th>
						<th class="px-4 py-3 text-left">Gold / Min</th>
						<th class="px-4 py-3 text-left">Damage Share</th>
						<th class="px-4 py-3 text-left">Vision / Game</th>
						<th class="px-4 py-3 text-left">Wards / Game</th>
						<th class="px-4 py-3 text-left">Signature</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
					{#each players as player}
						<tr class="transition hover:bg-slate-900/40">
							<th class="px-4 py-3 text-left font-medium text-slate-200">
								<div class="flex items-center gap-3">
									<PlayerAvatar
										player={player.name}
										class="h-9 w-9 shrink-0 border-slate-800/70 bg-slate-900/70"
										imageClass="object-cover"
										placeholderClass="text-[0.65rem]"
									/>
									<span>{player.name}</span>
								</div>
							</th>
							<td class="px-4 py-3 text-slate-300">{player.teams}</td>
							<td class="px-4 py-3 text-slate-300">{player.games}</td>
							<td class="px-4 py-3 text-slate-300">{player.wins}</td>
							<td class="px-4 py-3 text-slate-300">{player.losses}</td>
							<td class="px-4 py-3 text-slate-300">{player.winRate}</td>
							<td class="px-4 py-3 text-slate-300">{player.kda}</td>
							<td class="px-4 py-3 text-slate-300">{player.averageGameTime}</td>
							<td class="px-4 py-3 text-slate-300">{player.csPerMin}</td>
							<td class="px-4 py-3 text-slate-300">{player.damagePerMin}</td>
							<td class="px-4 py-3 text-slate-300">{player.goldPerMin}</td>
							<td class="px-4 py-3 text-slate-300">{player.damageShare}</td>
							<td class="px-4 py-3 text-slate-300">{player.visionScorePerGame}</td>
							<td class="px-4 py-3 text-slate-300">{player.wardsPerGame}</td>
							<td class="px-4 py-3 text-slate-300">
								{#if player.signatureChampion && player.signatureChampion !== '--'}
									<div class="flex items-center gap-2">
										<ChampionIcon
											champion={player.signatureChampion}
											class="h-8 w-8 shrink-0 border-slate-800/70 bg-slate-900/70"
											imageClass="object-cover"
											variant="square"
											framed={false}
										/>
										<span>{player.signatureChampion}</span>
									</div>
								{:else}
									<span>{player.signatureChampion}</span>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-5 py-6 text-sm text-slate-400"
		>
			No player data yet. Add a parsed game JSON to populate this leaderboard.
		</div>
	{/if}
</section>
