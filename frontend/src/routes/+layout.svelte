<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import favicon from '$lib/assets/favicon.svg';

	const { children } = $props();

	const navLinks = () => {
		const activePath = $page.url.pathname;
		const collectionId = $page.params.collectionId;
		const prefix = collectionId ? `/${collectionId}` : '';
		const draftHref = collectionId ? `${prefix}/Draft` : '/';
		const dashboardHref = collectionId ? `${prefix}/Dashboard` : '/Dashboard';
		const bracketHref = collectionId ? `${prefix}/Bracket` : '/Bracket';

		return [
			{
				href: draftHref,
				label: 'Draft Board',
				active: activePath === draftHref
			},
			{
				href: dashboardHref,
				label: 'Dashboard',
				active: activePath.startsWith(dashboardHref)
			},
			{
				href: bracketHref,
				label: 'Bracket',
				active: activePath.startsWith(bracketHref)
			}
		];
	};

	const baseHref = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}/Draft` : '/';
	};
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="min-h-screen bg-slate-950 text-slate-100">
	<header class="sticky top-0 z-40 border-b border-slate-900/60 bg-slate-950/85 backdrop-blur">
		<div class="mx-auto flex max-w-[1400px] flex-col gap-3 px-6 py-4">
			<div class="flex items-center justify-between">
				<a href={baseHref() || '/'} class="flex items-center gap-3">
					<span class="text-base font-semibold tracking-tight text-slate-200"
						>Tournament Control</span
					>
					<span
						class="rounded-full border border-pink-500/40 bg-pink-500/10 px-2 py-0.5 text-[11px] text-pink-200"
					>
						Beta
					</span>
				</a>
				<nav class="flex items-center gap-1 text-sm font-medium">
					{#each navLinks() as link}
						<a
							href={link.href}
							class={`rounded-lg px-3 py-1.5 transition ${
								link.active
									? 'bg-pink-500/20 text-pink-200 shadow-[0_0_20px_rgba(236,72,153,0.25)]'
									: 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
							}`}
						>
							{link.label}
						</a>
					{/each}
				</nav>
			</div>
		</div>
	</header>

	<main class="pb-20">{@render children?.()}</main>
</div>
