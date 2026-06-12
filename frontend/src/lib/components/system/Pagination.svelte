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
			class="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 py-1 text-xs font-semibold text-white/70 hover:border-[var(--color-accent)] hover:text-white aria-disabled:pointer-events-none aria-disabled:opacity-50"
		>
			&laquo;
		</a>

		{#each pages as p (p)}
			<a
				href={hrefFor(p)}
				aria-current={p === page ? 'page' : undefined}
				class={`rounded-md px-2 py-1 text-xs font-semibold ${
					p === page
						? 'border border-[var(--color-accent)] bg-[var(--color-accent)] text-black shadow-[0_0_12px_rgba(97,1,255,0.32)]'
						: 'border border-[var(--border-default)] bg-[var(--surface-card)] text-white/70 hover:border-[var(--color-accent)] hover:text-white'
				}`}
			>
				{p}
			</a>
		{/each}

		<a
			href={hrefFor(Math.min(totalPages, page + 1))}
			aria-disabled={page >= totalPages}
			class="rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 py-1 text-xs font-semibold text-white/70 hover:border-[var(--color-accent)] hover:text-white aria-disabled:pointer-events-none aria-disabled:opacity-50"
		>
			&raquo;
		</a>
	</nav>
{/if}
