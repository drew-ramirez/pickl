<script lang="ts">
	import type { MatchSummary } from './data-types';

	const props = $props<{
		data: {
			matches: MatchSummary[];
			fetchedAt: number;
		};
	}>();

	const matches = $derived(props.data?.matches ?? []);
	const lastUpdated = $derived(new Date(props.data?.fetchedAt ?? Date.now()));
</script>

<section class="space-y-6">
	<header class="flex items-center justify-between">
		<div class="space-y-1">
			<h1 class="text-2xl font-semibold text-slate-100">matches</h1>
			<p class="text-sm text-slate-400">last updated: {lastUpdated.toLocaleString()}</p>
		</div>
		<div class="text-sm text-slate-400">total: {matches.length}</div>
	</header>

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
								{m.winner} won • {m.red.kills}-{m.blue.kills} • {m.gameTime}
							</h3>
							<p class="text-sm text-slate-400">
								{m.topDamage
									? `top damage: ${m.topDamage.summoner} (${Math.round(m.topDamage.amount).toLocaleString()})`
									: ''}
							</p>
						</div>
						<div class="flex flex-col items-start gap-1 text-sm text-slate-300 md:items-end">
							<span
								class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-200"
							>
								{m.winner}
							</span>
							<p>{m.dateText}</p>
							<p>
								gold {Math.round(m.red.gold).toLocaleString()} / {Math.round(
									m.blue.gold
								).toLocaleString()}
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
