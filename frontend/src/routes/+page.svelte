<script lang="ts">
	import { page } from '$app/stores';

	export let data: {
		collections: Array<{ collectionId: string; name: string }>;
		viewer: { id: string; username: string | null; primaryCollection: string | null } | null;
	};

	const collections = data.collections ?? [];
	const viewer = data.viewer;
	const isAuthenticated = Boolean(viewer);
	const primaryCollectionId = viewer?.primaryCollection ?? null;
	const dashboardHref = primaryCollectionId ? `/${primaryCollectionId}/Dashboard` : null;

	function loginHref(collectionId?: string) {
		const params = new URLSearchParams();
		if (collectionId) params.set('collectionId', collectionId);
		params.set('redirectTo', `${$page.url.pathname}${$page.url.search}`);
		return `/auth/discord?${params.toString()}`;
	}

	const heroPrimaryHref = dashboardHref ?? loginHref();
	const heroPrimaryLabel = isAuthenticated ? 'Enter Tournament Control' : 'Sign in with Discord';
	const heroSecondaryHref = '#collections';
	const heroSecondaryLabel = 'Browse collections';

	const featureHighlights = [
		{
			title: 'Tounrament Pick’Ems',
			body: 'Pick’em templates that score themselves off match results and know which players are on which team.'
		},
		{
			title: 'Control Every Stage',
			body: 'Draftboards, Bracket Simulators, and match logistics in one collection workspace.'
		},
		{
			title: 'Showcase Your Scene',
			body: 'Share collections populated with stats from your community inhouses and tournaments.'
		}
	];
</script>

<div class="relative overflow-hidden">
	<video
		class="absolute inset-0 h-full w-full object-cover"
		src="/media/Amumu.mp4"
		autoplay
		muted
		loop
		playsinline
		poster="/media/Amumu.mp4"
	></video>
	<div class="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"></div>
	<div class="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col gap-16 px-6 py-24 text-slate-100">
		<section class="flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
			<div class="max-w-xl space-y-6">
				<div class="space-y-2">
					<span class="inline-flex items-center gap-2 rounded-full border border-pink-500/50 bg-pink-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-pink-200">
						PickL
					</span>
					<h1 class="text-4xl font-bold tracking-tight sm:text-5xl">
						Predictions, Insights, Collection Kit <span class="text-pink-300"> for League</span>
					</h1>
					<p class="text-sm text-slate-200/80">
						Curate every stage of your community tournaments with Pick'Ems templates, live dashboards,
						brackets simulators, roster generation, all in one control center.
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-4">
					<a
						href={heroPrimaryHref}
						class="inline-flex items-center justify-center rounded-full border border-pink-500/60 bg-pink-500/20 px-6 py-3 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/30"
					>
						{heroPrimaryLabel}
					</a>
					<a
						href={heroSecondaryHref}
						class="inline-flex items-center justify-center rounded-full border border-slate-800/80 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-200/60 hover:text-slate-100"
					>
						{heroSecondaryLabel}
					</a>
				</div>
				<div class="grid gap-4 md:grid-cols-3">
					{#each featureHighlights as feature}
						<div class="rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-5 shadow-[0_18px_60px_rgba(10,12,30,0.4)] backdrop-blur">
							<h3 class="text-sm font-semibold text-slate-100">{feature.title}</h3>
							<p class="mt-2 text-xs text-slate-300/80 leading-relaxed">{feature.body}</p>
						</div>
					{/each}
				</div>
			</div>
			<div class="hidden max-w-lg flex-1 flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.08] p-6 shadow-[0_30px_80px_rgba(10,12,28,0.55)] backdrop-blur-xl lg:flex">
				<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-200/60">
					One console for every bracket
				</p>
				<ul class="space-y-3 text-sm text-slate-100/80">
					<li class="flex items-start gap-3">
						<span class="mt-1 h-2 w-2 rounded-full bg-pink-400"></span>
						<span>Run crystal-ball Pick’Em games that auto-score once games are uploaded</span>
					</li>
					<li class="flex items-start gap-3">
						<span class="mt-1 h-2 w-2 rounded-full bg-pink-400"></span>
						<span>Draft teams and adjust first-round matchups in Brackets</span>
					</li>
					<li class="flex items-start gap-3">
						<span class="mt-1 h-2 w-2 rounded-full bg-pink-400"></span>
						<span>Create a Collection to house your Community, and Collect aggregated stats</span>
					</li>
				</ul>
				<div class="mt-auto rounded-2xl bg-pink-500/10 p-4 text-xs text-pink-200 border border-pink-500/30">
					<span class="font-semibold uppercase tracking-[0.35em] text-pink-300">new</span>
					<p class="mt-2 font-semibold text-sm text-pink-100">
						GEN.G Esports LOST TO KT ROLSTER HAHA CHOKEY 6 7 
					</p>
				</div>
			</div>
		</section>

		{#if collections.length}
			<section id="collections" class="space-y-6">
				<div class="flex flex-col gap-2">
					<h2 class="text-sm font-semibold uppercase tracking-[0.35em] text-slate-300">
						Collections in focus
					</h2>
					<p class="text-xs text-slate-300/80">
						Browse the events powered by PickL. Tap a card to dive into its dashboards.
					</p>
				</div>
				<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
					{#each collections as collection}
						<a
							class="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06] p-6 text-left shadow-[0_22px_70px_rgba(10,12,28,0.55)] backdrop-blur transition hover:-translate-y-1 hover:border-pink-400/60 hover:shadow-[0_30px_90px_rgba(236,72,153,0.25)]"
							href={isAuthenticated ? `/${collection.collectionId}/Dashboard` : loginHref(collection.collectionId)}
						>
							<div class="absolute inset-0 bg-gradient-to-br from-white/12 via-transparent to-transparent opacity-0 transition group-hover:opacity-100"></div>
							<div class="relative z-10 space-y-3">
								<div class="flex items-center justify-between gap-2">
									<span class="rounded-full border border-pink-500/40 bg-pink-500/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-pink-200">
										Collection
									</span>
									<span class="text-[10px] text-slate-400">ID: {collection.collectionId}</span>
								</div>
								<p class="text-lg font-semibold text-slate-100">{collection.name}</p>
								<p class="text-xs text-slate-300/80">
									Dashboards, Pick’Em templates, bracket controls, and roster intelligence tailored for this event.
								</p>
								<span class="inline-flex items-center gap-2 text-xs font-semibold text-pink-200">
									{isAuthenticated ? 'View dashboard' : 'Unlock with Discord'}
									<span aria-hidden="true" class="transition group-hover:translate-x-1">➜</span>
								</span>
							</div>
						</a>
					{/each}
				</div>
			</section>
		{/if}
	</div>
</div>
