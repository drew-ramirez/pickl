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
			nextCursor: string | null;
			hasMore: boolean;
			cursor?: string | null;
			fetchedAt: number;
			scopeParam?: string;
		};
	}>();

	const items = $derived(props.data.matches);
	const page = $derived(props.data.page);
	const limit = $derived(props.data.limit);
	const total = $derived(props.data.total);
	const nextCursor = $derived(props.data.nextCursor);
	const hasMore = $derived(props.data.hasMore);
	const cursor = $derived(props.data.cursor ?? null);
	const scopeParam = $derived(props.data.scopeParam ?? 'all');

	afterNavigate(() => {
		window.scrollTo({ top: 0, behavior: 'smooth' });
	});

	function hrefFor(next?: string | null): string {
		const search = new URLSearchParams();
		search.set('limit', String(limit));
		if (scopeParam && scopeParam !== 'all') search.set('scope', scopeParam);
		if (next) search.set('cursor', next);
		return `?${search.toString()}`;
	}
</script>

<section id="top" class="space-y-6">
	<MatchesHeader lastUpdated={props.data.fetchedAt} {total} />

	{#if items.length}
		<div class="space-y-4">
			{#each items as m}
				<MatchesListRow match={m} />
			{/each}
		</div>

		<nav class="flex items-center justify-between gap-3 pt-3" aria-label="Matches pages">
			<a
				href={hrefFor(null)}
				aria-disabled={!cursor && page === 1}
				class="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold text-white/70 hover:border-[var(--color-accent)] hover:text-white aria-disabled:pointer-events-none aria-disabled:opacity-50"
			>
				Newest
			</a>

			<a
				href={nextCursor ? hrefFor(nextCursor) : hrefFor(null)}
				aria-disabled={!hasMore || !nextCursor}
				class="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold text-white/70 hover:border-[var(--color-accent)] hover:text-white aria-disabled:pointer-events-none aria-disabled:opacity-50"
			>
				Next
			</a>
		</nav>
	{:else}
		<p class="rounded-lg border border-slate-900/60 bg-slate-900/30 p-4 text-sm text-slate-400">
			NO MATCHES HAVE BEEN ADDED YET
		</p>
	{/if}
</section>
