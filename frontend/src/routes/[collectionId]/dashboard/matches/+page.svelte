<script lang="ts">
	import type { MatchSummary } from './data-types';
	import MatchesHeader from '$lib/components/matches/MatchesHeader.svelte';

	const props = $props<{
		data: { matches: MatchSummary[]; fetchedAt: number };
	}>();

	const matches = $derived(props.data?.matches ?? []);
	const fetchedAt = $derived(props.data?.fetchedAt ?? Date.now());
</script>

<section class="space-y-6">
	<MatchesHeader lastUpdated={fetchedAt} total={matches.length} />

	{#if matches.length}
		<div class="space-y-4">
			{#each matches as m}
				<div class="rounded-xl border border-slate-900/60 bg-slate-900/30 px-5 py-4">
					<div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
						<div class="space-y-1">
							<p class="text-xs uppercase tracking-wide text-slate-500">
								{m.map} • {m.queue}
							</p>
							<h3 class="text-lg font-semibold text-slate-100">
								{m.winner} Won • {m.red.kills}-{m.blue.kills} • {m.gameTime}
							</h3>
							{#if m.topDamage}
								<p class="text-sm text-slate-400">
									Top Damage: {m.topDamage.summoner} ({Math.round(
										m.topDamage.amount
									).toLocaleString()})
								</p>
							{/if}
						</div>
						<div class="flex flex-col items-start gap-1 text-sm text-slate-300 md:items-end">
							<span
								class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200"
							>
								{m.winner}
							</span>
							<p>{m.dateText}</p>
							<p>
								Gold {Math.round(m.red.gold).toLocaleString()} /
								{Math.round(m.blue.gold).toLocaleString()}
							</p>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
			no matches have been added yet
		</p>
	{/if}
</section>
