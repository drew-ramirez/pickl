<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import TeamLineUp from './TeamLineUp.svelte';
	import MatchStatsDetails from './MatchStatsDetails.svelte';

	const props = $props<{ match: MatchSummary }>();
	const m = $derived(props.match);
	const blueLabel = $derived(m.blue.displayName ?? m.blue.shortName ?? m.blue.name ?? 'Blue Side');
	const redLabel = $derived(m.red.displayName ?? m.red.shortName ?? m.red.name ?? 'Red Side');
	const winnerLabel = $derived(m.winner === 'Blue Side' ? blueLabel : redLabel);
	const vsLabel = $derived(`${blueLabel} vs ${redLabel}`);
	let open = $state(false);

	function headerTintStyle(winner: 'Blue Side' | 'Red Side', winPercent = 70) {
		const W = Math.max(0, Math.min(100, winPercent));
		const FEATHER = 8; // % width of the soft edge

		const blueSolid = 'rgba(59,130,246,0.24)'; // stronger alpha
		const redSolid = 'rgba(244,63,94,0.24)';
		const clear = 'rgba(0,0,0,0)';

		if (winner === 'Blue Side') {
			// solid blue to W%, then feather to clearm loser gets a shorter red feather from the right
			return `
      --cut:${W}%;
      background:
        linear-gradient(to right,
          ${blueSolid} 0%,
          ${blueSolid} var(--cut),
          ${clear} calc(var(--cut) + ${FEATHER}%)
        ),
        linear-gradient(to left,
          ${redSolid} 0%,
          ${redSolid} calc(100% - var(--cut)),
          ${clear} calc(100% - var(--cut) + ${FEATHER}%)
        );
    `;
		} else {
			return `
      --cut:${W}%;
      background:
        linear-gradient(to left,
          ${redSolid} 0%,
          ${redSolid} var(--cut),
          ${clear} calc(var(--cut) + ${FEATHER}%)
        ),
        linear-gradient(to right,
          ${blueSolid} 0%,
          ${blueSolid} calc(100% - var(--cut)),
          ${clear} calc(100% - var(--cut) + ${FEATHER}%)
        );
    `;
		}
	}
</script>

<article class="rounded-xl border border-slate-900/60 bg-slate-900/30">
	<!-- header -->
	<div class="relative px-5 py-4">
		<div
			class="pointer-events-none absolute inset-0 z-0 rounded-t-xl"
			style={headerTintStyle(m.winner, 66)}
		></div>
		<div class="grid grid-cols-1 gap-6 md:grid-cols-[1fr_auto_1fr] md:items-start">
			<!-- left lineup -->
			<TeamLineUp team={m.blue} label="BLUE" accent="blue" />

			<!-- centered summary -->
			<div class="text-center">
				<div class="font-semibold text-slate-200">
					{winnerLabel} WON • {m.blue.kills}-{m.red.kills} • {m.gameTime}
				</div>
				<div class="text-xs text-slate-400">{vsLabel}</div>
				<div class="text-xs text-slate-400">{m.map} • {m.queue} • {m.dateText}</div>
				{#if m.topDamage}
					<div class="mt-0.5 text-xs text-slate-400">
						TOP DMG: {m.topDamage.summoner} ({Math.round(m.topDamage.amount).toLocaleString()})
					</div>
				{/if}
			</div>

			<!-- right lineup -->
			<TeamLineUp team={m.red} label="RED" accent="red" />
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
		<div class="px-5 pt-3 pb-5">
			<MatchStatsDetails match={m} />
		</div>
	{/if}
</article>
