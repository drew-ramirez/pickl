<script lang="ts">
	const props = $props<{
		page: number;
		totalPages: number;
		hrefFor: (page: number) => string;
		class?: string;
	}>();

	const page = $derived(Math.max(1, props.page ?? 1));
	const totalPages = $derived(Math.max(1, props.totalPages ?? 1));
	const hrefFor = $derived(props.hrefFor);
	const className = $derived(props.class ?? '');

	const pages = $derived(Array.from({ length: totalPages }, (_, i) => i + 1));
</script>

{#if totalPages > 1}
	<nav class={`flex items-center justify-center gap-1 ${className}`} aria-label="Pagination">
		<a
			href={hrefFor(Math.max(1, page - 1))}
			aria-disabled={page === 1}
			class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-xs font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
		>
			&laquo;
		</a>

		{#each pages as p}
			<a
				href={hrefFor(p)}
				aria-current={p === page ? 'page' : undefined}
				class={`rounded-md px-2 py-1 text-xs font-semibold tracking-wide ${
					p === page
						? 'bg-slate-700 text-slate-100'
						: 'border border-slate-800/60 bg-slate-900/50 text-slate-200 hover:bg-slate-800/40'
				}`}
			>
				{p}
			</a>
		{/each}

		<a
			href={hrefFor(Math.min(totalPages, page + 1))}
			aria-disabled={page >= totalPages}
			class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-xs font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40 aria-disabled:pointer-events-none aria-disabled:opacity-50"
		>
			&raquo;
		</a>
	</nav>
{/if}
