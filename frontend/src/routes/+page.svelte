<script lang="ts">
	import { page } from '$app/stores';

	export let data: {
		collections: Array<{ collectionId: string; name: string }>;
	};

	const collections = data.collections ?? [];

	const loginHref = (collectionId?: string) => {
		const params = new URLSearchParams();
		if (collectionId) params.set('collectionId', collectionId);
		params.set('redirectTo', `${$page.url.pathname}${$page.url.search}`);
		return `/auth/discord?${params.toString()}`;
	};
</script>

<div
	class="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-10 px-6 py-20 text-center text-slate-100"
>
	<div class="space-y-3">
		<h1 class="text-4xl font-semibold tracking-tight text-slate-100">
			Sign in to Tournament Control
		</h1>
		<p class="text-sm text-slate-400">
			Authenticate with Discord to manage your brackets, dashboards, and Pick Ems for the
			collections you have access to.
		</p>
	</div>

	<a
		href={loginHref()}
		class="inline-flex items-center justify-center rounded-xl border border-pink-500/60 bg-pink-500/20 px-6 py-3 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/30"
	>
		Sign in with Discord
	</a>

	{#if collections.length}
		<div
			class="w-full max-w-xl rounded-2xl border border-slate-900/60 bg-slate-900/40 p-6 text-left"
		>
			<h2 class="text-sm font-semibold tracking-[0.25em] text-slate-500 uppercase">
				Available Collections
			</h2>
			<ul class="mt-4 space-y-3">
				{#each collections as collection}
					<li
						class="flex items-center justify-between rounded-lg border border-slate-900/60 bg-slate-950/60 px-4 py-3 text-sm"
					>
						<div>
							<p class="font-semibold text-slate-200">{collection.name}</p>
							<p class="text-xs text-slate-500">ID: {collection.collectionId}</p>
						</div>
						<a
							class="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-pink-500/60 hover:bg-pink-500/10 hover:text-pink-200"
							href={loginHref(collection.collectionId)}
						>
							Request access
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
