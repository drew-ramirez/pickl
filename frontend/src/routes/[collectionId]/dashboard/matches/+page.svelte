<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import MatchesHeader from '$lib/components/matches/MatchesHeader.svelte';
	import MatchesListRow from '$lib/components/matches/MatchesListRow.svelte';

	const props = $props<{
		data: {
			matches: MatchSummary[];
			fetchedAt: number;
		};
	}>();

	const matches = $derived(props.data?.matches ?? []);
	const fetchedAt = $derived(props.data?.fetchedAt ?? Date.now());
</script>

<section class="space-y-6">
	<MatchesHeader title="MATCHES" lastUpdated={fetchedAt} total={matches.length} />

	{#if matches.length}
		<div class="space-y-4">
			{#each matches as m}
				<MatchesListRow match={m} />
			{/each}
		</div>
	{:else}
		<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
			NO MATCHES HAVE BEEN ADDED YET
		</p>
	{/if}
</section>
