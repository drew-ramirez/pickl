<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import MatchesHeader from '$lib/components/matches/MatchesHeader.svelte';
	import MatchesListRow from '$lib/components/matches/MatchesListRow.svelte';
	import Pagination from '$lib/components/system/Pagination.svelte';
	import { afterNavigate } from '$app/navigation';

	const props = $props<{
		data: {
			matches: MatchSummary[];
			page: number;
			limit: number;
			total: number;
			fetchedAt: number;
			scopeParam?: string;
		};
	}>();

	const items = $derived(props.data.matches);
	const page = $derived(props.data.page);
	const limit = $derived(props.data.limit);
	const total = $derived(props.data.total);
	const totalPages = $derived(Math.max(1, Math.ceil(total / limit)));
	const scopeParam = $derived(props.data.scopeParam ?? 'all');

	afterNavigate(() => {
		window.scrollTo({ top: 0, behavior: 'smooth' });
	});

	function hrefFor(p: number): string {
		const search = new URLSearchParams();
		search.set('page', String(p));
		search.set('limit', String(limit));
		if (scopeParam && scopeParam !== 'all') search.set('scope', scopeParam);
		return `?${search.toString()}`;
	}
</script>

<section id="top" class="space-y-6">
	<MatchesHeader title="MATCHES" lastUpdated={props.data.fetchedAt} {total} />

	{#if items.length}
		<div class="space-y-4">
			{#each items as m}
				<MatchesListRow match={m} />
			{/each}
		</div>

		<Pagination page={page} {totalPages} hrefFor={hrefFor} class="pt-3" />
	{:else}
		<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
			NO MATCHES HAVE BEEN ADDED YET
		</p>
	{/if}
</section>
