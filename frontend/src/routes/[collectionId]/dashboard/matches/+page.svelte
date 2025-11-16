<script lang="ts">
	import type { MatchSummary } from '$lib/types/matches';
	import MatchesHeader from '$lib/components/matches/MatchesHeader.svelte';
	import MatchesListRow from '$lib/components/matches/MatchesListRow.svelte';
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

	const pages = $derived(Array.from({ length: totalPages }, (_, i) => i + 1));
</script>

<section id="top" class="space-y-6">
	<MatchesHeader title="MATCHES" lastUpdated={props.data.fetchedAt} {total} />

	{#if items.length}
		<div class="space-y-4">
			{#each items as m}
				<MatchesListRow match={m} />
			{/each}
		</div>

		{#if totalPages > 1}
			<nav class="flex items-center justify-center gap-1 pt-3">
				<!-- prev -->
				<a
					href={hrefFor(Math.max(1, page - 1))}
					aria-disabled={page === 1}
					class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-xs font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
				>
					‹
				</a>

				<!-- numbers -->
				{#each pages as p}
					<a
						href={hrefFor(p)}
						class={`rounded-md px-2 py-1 text-xs font-semibold tracking-wide ${
							p === page
								? 'bg-slate-700 text-slate-100'
								: 'border border-slate-800/60 bg-slate-900/50 text-slate-200 hover:bg-slate-800/40'
						}`}
					>
						{p}
					</a>
				{/each}

				<!-- next -->
				<a
					href={hrefFor(Math.min(totalPages, page + 1))}
					aria-disabled={page >= totalPages}
					class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-xs font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
				>
					›
				</a>
			</nav>
		{/if}
	{:else}
		<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
			NO MATCHES HAVE BEEN ADDED YET
		</p>
	{/if}
</section>
