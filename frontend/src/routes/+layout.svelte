<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import favicon from '$lib/assets/favicon.svg';

	const { children } = $props();

const links = [
	{ href: '/', label: 'Draft Board', match: /^\/$/ },
	{ href: '/stats', label: 'Dashboard', match: /^\/stats(?!\/bracket)/ },
	{ href: '/stats/bracket', label: 'Bracket', match: /^\/stats\/bracket/ }
];

	const isActive = (href: string, match: RegExp) => match.test($page.url.pathname);
	const isStatsRoute = () => $page.url.pathname.startsWith('/stats');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="min-h-screen bg-slate-950 text-slate-100">
	<header class="sticky top-0 z-40 border-b border-slate-900/60 bg-slate-950/85 backdrop-blur">
		<div class="mx-auto flex max-w-[1400px] flex-col gap-3 px-6 py-4">
			<div class="flex items-center justify-between">
				<a href="/" class="flex items-center gap-3">
					<span class="text-base font-semibold tracking-tight text-slate-200">Tournament Control</span>
					<span class="rounded-full border border-pink-500/40 bg-pink-500/10 px-2 py-0.5 text-[11px] text-pink-200">
						Beta
					</span>
				</a>
				<nav class="flex items-center gap-1 text-sm font-medium">
					{#each links as link}
						<a
							href={link.href}
							class={`rounded-lg px-3 py-1.5 transition ${
								isActive(link.href, link.match)
									? 'bg-pink-500/20 text-pink-200 shadow-[0_0_20px_rgba(236,72,153,0.25)]'
									: 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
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
