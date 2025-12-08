<script lang="ts">
	import { page } from '$app/stores';
	import PageHero from '$lib/components/layout/PageHero.svelte';
	import PillNav from '$lib/components/system/PillNav.svelte';

	const { data, children } = $props<{
		data: any;
	}>();

	const currentPath = $derived($page.url.pathname);
	const collectionId = $derived($page.params.collectionId ?? '');
	const isCollectionAdmin = $derived(($page.data as any)?.viewer?.isCollectionAdmin ?? false);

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

<div class="dashboard-shell relative flex min-h-screen flex-col">
	<div
		class="radial-bg absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.06),_transparent_55%)]"
	></div>

	<section class="mx-auto w-full max-w-[1400px] flex-1 space-y-10 px-6 py-10">
		<PageHero
			eyebrow="Upload"
			title="Screenshot Import &amp; Edits"
			subtitle="Import new games from screenshots or load an existing game to make corrections."
			background="solid"
		>
			{#if isCollectionAdmin}
				{#snippet rightActions()}
					<span
						class="inline-flex items-center gap-2 rounded-full border border-emerald-500/60 bg-emerald-500/10 px-3 py-1 text-xs font-semibold tracking-[0.3em] text-emerald-200 uppercase shadow-[0_0_18px_rgba(16,185,129,0.25)]"
					>
						Admin Mode
					</span>
				{/snippet}
			{/if}

			{#snippet leftActions()}
				<PillNav
					items={links.map((link) => ({
						label: `${link.label}${link.disabled ? ' (soon)' : ''}`,
						href: link.href,
						active: isActive(link.href),
						disabled: link.disabled
					}))}
				/>
			{/snippet}
		</PageHero>

		{@render children?.()}
	</section>
</div>
