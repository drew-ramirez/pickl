<script lang="ts">
	import { page } from '$app/stores';

	const prefix = () => {
		const collectionId = $page.params.collectionId;
		return collectionId ? `/${collectionId}` : '';
	};

	const toHref = (path: string) => {
		const base = prefix();
		if (path === '/') return base || '/';
		return `${base}${path}`;
	};

	const tabs = () => [
		{ href: toHref('/stats'), label: 'Overview' },
		{ href: toHref('/stats/players'), label: 'Players' },
		{ href: toHref('/stats/champions'), label: 'Champions' },
		{ href: toHref('/stats/pickems'), label: 'Pick Ems' },
		{ href: toHref('/stats/grids'), label: 'Stat Grids' }
	];

	const isActive = (href: string) => $page.url.pathname === href;
	const isBracket = () => $page.url.pathname.startsWith(`${prefix()}/stats/bracket`);

	const { children } = $props();
</script>

<div class="relative overflow-hidden bg-slate-950">
	<div
		class="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.08),_transparent_55%)]"
	></div>

	{#if isBracket()}
		<section class="mx-auto w-full max-w-[min(1800px,100vw-2rem)] px-8 py-10">
			{@render children?.()}
		</section>
	{:else}
		<section class="mx-auto w-full max-w-[min(1600px,100vw-4rem)] space-y-10 px-10 py-10">
			<header
				class="rounded-2xl border border-slate-900/60 bg-slate-900/40 px-6 py-7 shadow-[0_24px_60px_rgba(15,23,42,0.45)] backdrop-blur"
			>
				<div class="space-y-3">
					<div>
						<p class="text-xs font-semibold tracking-[0.32em] text-slate-500 uppercase">
							Tournament Analytics
						</p>
						<h1 class="mt-1 text-3xl font-semibold tracking-tight text-slate-100">
							Tiewhy TCS Dashboard
						</h1>
					</div>
					<p class="max-w-2xl text-sm text-slate-400">
						Dive into parsed match reports, sortable stat grids, and player-level breakdowns.
					</p>
					<nav class="flex flex-wrap gap-2 text-xs font-semibold">
						{#each tabs() as tab}
							<a
								href={tab.href}
								class={`rounded-full border px-4 py-1.5 transition ${
									isActive(tab.href)
										? 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]'
										: 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-600 hover:text-slate-100'
								}`}
							>
								{tab.label}
							</a>
						{/each}
					</nav>
				</div>
			</header>

			<section>
				{@render children?.()}
			</section>
		</section>
	{/if}
</div>
