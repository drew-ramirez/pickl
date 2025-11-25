<script lang="ts">
	import { page } from '$app/stores';

	const { data, children } = $props<{
		data: any;
	}>();

	const currentPath = $derived($page.url.pathname);
	const collectionId = $derived($page.params.collectionId ?? '');

	const links = $derived([
		{
			href: `/${collectionId}/upload/screenshot-import`,
			label: 'Screenshot Import'
		},
		{
			href: `/${collectionId}/upload/edit`,
			label: 'Edit'
		},
		{
			href: `/${collectionId}/upload/manual-entry`,
			label: 'Manual Entry',
			disabled: true
		}
	]);

	function isActive(href: string) {
		return currentPath.startsWith(href);
	}
</script>

<div class="relative flex min-h-screen flex-col">
	<div
		class="absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.06),_transparent_55%)]"
	></div>

	<section class="mx-auto w-full max-w-[1400px] space-y-6 px-6 py-8">
		<header class="rounded-3xl border border-slate-900/70 bg-slate-900/50 px-8 py-6 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur">
			<p class="text-xs font-semibold tracking-[0.45em] text-pink-300/70 uppercase">Upload</p>
			<h1 class="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
				Screenshot Import &amp; Edits
			</h1>
			<p class="mt-2 max-w-2xl text-sm text-slate-300">
				Import new games from screenshots or load an existing game to make corrections. Manual entry is coming soon.
			</p>

			<nav class="mt-4 flex flex-wrap items-center gap-2">
				{#each links as link}
					<a
						class={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
							isActive(link.href)
								? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]'
								: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-700 hover:text-slate-100'
						} ${link.disabled ? 'pointer-events-none opacity-60' : ''}`}
						href={link.href}
						aria-disabled={link.disabled}
					>
						{link.label}{link.disabled ? ' (soon)' : ''}
					</a>
				{/each}
			</nav>
		</header>

		{@render children?.()}
	</section>
</div>
