<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import ChampionStrip from '$lib/components/matches/ChampionStrip.svelte';
	import ObjectivesRail from '$lib/components/matches/ObjectivesRail.svelte';
	import TeamTotalsCombined from '$lib/components/matches/TeamTotalsCombined.svelte';
	import PlayerComparePanel from '$lib/components/matches/PlayerComparePanel.svelte';

	const props = $props<{ match: MatchSummary }>();
	const m = $derived(props.match);
	let open = $state(false);
</script>

<article class="rounded-xl border border-slate-900/60 bg-slate-900/30">
	<!-- top summary -->
	<div class="px-5 py-4">
		<div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
			<div class="flex items-center gap-3">
				<span class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-300">BLUE</span>
				<ChampionStrip team={m.blue} size={36} />
			</div>

			<div class="text-center">
				<div class="text-slate-200 font-semibold">
					{m.winner.toUpperCase()} WON • {m.blue.kills}-{m.red.kills} • {m.gameTime}
				</div>
				<div class="text-xs text-slate-400">{m.map} • {m.queue} • {m.dateText}</div>
				{#if m.topDamage}
					<div class="text-xs text-slate-400 mt-0.5">
						TOP DMG: {m.topDamage.summoner} ({Math.round(m.topDamage.amount).toLocaleString()})
					</div>
				{/if}
			</div>

			<div class="flex items-center justify-end gap-3">
				<ChampionStrip team={m.red} size={36} />
				<span class="rounded-md bg-slate-800/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-300">RED</span>
			</div>
		</div>
	</div>

	<div class="flex items-center justify-between gap-2 border-t border-slate-900/60 px-5 py-2">
		<div class="text-[11px] tracking-wide text-slate-400">Overview</div>
		<button
			type="button"
			class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-[11px] font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40"
			onclick={() => (open = !open)}
			aria-expanded={open}
		>
			{open ? 'HIDE DETAILS' : 'SHOW DETAILS'}
		</button>
	</div>

	{#if open}
		<div class="space-y-4 px-5 pb-5 pt-3">
			<PlayerComparePanel players={[...m.blue.players, ...m.red.players]} />
            <TeamTotalsCombined blue={m.blue} red={m.red} />
            <ObjectivesRail blue={m.blue} red={m.red} />
		</div>
	{/if}
</article>
