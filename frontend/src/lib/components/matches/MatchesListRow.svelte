<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import ChampionStrip from '$lib/components/matches/ChampionStrip.svelte';
	import ObjectivesRail from '$lib/components/matches/ObjectivesRail.svelte';
	import PlayerComparePanel from '$lib/components/matches/PlayerComparePanel.svelte';

	const props = $props<{ match: MatchSummary }>();

	const m = $derived(props.match);
	let open = $state(false);
</script>

<article class="rounded-xl border border-slate-900/60 bg-slate-900/30">
	<!-- top row -->
	<div class="px-5 py-4">
		<div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
			<!-- blue side -->
			<div class="flex items-center gap-3">
				<span
					class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-300"
				>
					BLUE
				</span>
				<ChampionStrip team={m.blue} size={36} />
			</div>

			<!-- center meta -->
			<div class="text-center">
				<div class="font-semibold text-slate-200">
					{m.winner.toUpperCase()} WON • {m.blue.kills}-{m.red.kills} • {m.gameTime}
				</div>
				<div class="text-xs text-slate-400">{m.map} • {m.queue} • {m.dateText}</div>
				{#if m.topDamage}
					<div class="mt-0.5 text-xs text-slate-400">
						TOP DMG: {m.topDamage.summoner} ({Math.round(m.topDamage.amount).toLocaleString()})
					</div>
				{/if}
			</div>

			<!-- red side -->
			<div class="flex items-center justify-end gap-3">
				<ChampionStrip team={m.red} size={36} />
				<span
					class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-300"
				>
					RED
				</span>
			</div>
		</div>
	</div>

	<!-- controls -->
	<div class="flex items-center justify-between border-t border-slate-900/60 px-5 py-2">
		<div class="text-[11px] tracking-wide text-slate-400">OBJECTIVES & TEAM TOTALS</div>
		<button
			type="button"
			class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-[11px] font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40"
			onclick={() => (open = !open)}
			aria-expanded={open}
			aria-controls="details"
		>
			{open ? 'HIDE DETAILS' : 'SHOW DETAILS'}
		</button>
	</div>

	<!-- details -->
	{#if open}
		<div id="details" class="space-y-4 px-5 pb-5 pt-3">
			<ObjectivesRail blue={m.blue} red={m.red} />

			<div class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-md border border-slate-800/60 bg-slate-900/40 p-3">
					<h4 class="mb-2 text-xs font-semibold tracking-wide text-slate-400">BLUE TOTALS</h4>
					<ul class="space-y-1 text-xs text-slate-300">
						<li>DAMAGE: {m.blue.totalDamageToChamps.toLocaleString()}</li>
						<li>VISION: {m.blue.totalVisionScore.toLocaleString()}</li>
						<li>OBJECTIVE DMG: {m.blue.totalObjectiveDamage.toLocaleString()}</li>
						<li>CS: {m.blue.totalCs.toLocaleString()}</li>
						<li>GOLD: {Math.round(m.blue.gold).toLocaleString()}</li>
					</ul>
				</div>
				<div class="rounded-md border border-slate-800/60 bg-slate-900/40 p-3">
					<h4 class="mb-2 text-xs font-semibold tracking-wide text-slate-400">RED TOTALS</h4>
					<ul class="space-y-1 text-xs text-slate-300">
						<li>DAMAGE: {m.red.totalDamageToChamps.toLocaleString()}</li>
						<li>VISION: {m.red.totalVisionScore.toLocaleString()}</li>
						<li>OBJECTIVE DMG: {m.red.totalObjectiveDamage.toLocaleString()}</li>
						<li>CS: {m.red.totalCs.toLocaleString()}</li>
						<li>GOLD: {Math.round(m.red.gold).toLocaleString()}</li>
					</ul>
				</div>
			</div>

			<!-- compare two players -->
			<PlayerComparePanel players={[...m.blue.players, ...m.red.players]} />
		</div>
	{/if}
</article>
