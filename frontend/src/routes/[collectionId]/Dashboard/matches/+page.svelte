<script lang="ts">
	const props = $props<{
		data: {
			matchTimeline: Array<{
				code: string;
				games: string;
				keyMoment?: string | null;
				result: string;
				date: string;
				duration: string;
			}>;
		};
	}>();

	const matchTimeline = $derived(props.data?.matchTimeline ?? []);
</script>

<section class="space-y-6">
	<header>
		<h1 class="text-2xl font-semibold text-slate-100">Match Timeline</h1>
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
