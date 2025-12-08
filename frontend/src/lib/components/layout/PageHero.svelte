<script lang="ts">
	import type { Snippet } from 'svelte';

	const props = $props<{
		eyebrow?: string;
		title: string;
		subtitle?: string;
		badge?: { label: string; tone?: 'pink' | 'emerald' | 'slate' };
		background?: 'radial' | 'solid';
		featuredIconUrl?: string | null;
		featuredIconAlt?: string;
		leftActions?: Snippet;
		rightActions?: Snippet;
		children?: Snippet;
	}>();

	const eyebrow = $derived(props.eyebrow ?? '');
	const title = $derived(props.title);
	const subtitle = $derived(props.subtitle ?? '');
	const badge = $derived(props.badge ?? null);
	const background = $derived(props.background ?? 'radial');
	const featuredIconUrl = $derived(props.featuredIconUrl ?? null);
	const featuredIconAlt = $derived(props.featuredIconAlt ?? `${title} badge`);
	const leftActions = $derived(props.leftActions);
	const rightActions = $derived(props.rightActions);
	const children = $derived(props.children);

	const badgeTone = (tone?: 'pink' | 'emerald' | 'slate') => {
		switch (tone) {
			case 'emerald':
				return 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]';
			case 'slate':
				return 'border-slate-700/80 bg-slate-900/50 text-slate-300';
			default:
				return 'border-pink-500/60 bg-pink-500/20 text-pink-200 shadow-[0_0_24px_rgba(236,72,153,0.25)]';
		}
	};

	const surfaceClass = $derived(
		background === 'solid'
			? 'bg-slate-900/50'
			: 'bg-[radial-gradient(circle_at_top,_rgba(236,72,153,0.12),_transparent_65%)]'
	);
</script>

<div
	class={`relative z-[3000] w-full overflow-visible rounded-3xl border border-slate-900/70 ${surfaceClass} px-8 pt-6 pb-0 shadow-[0_24px_80px_rgba(8,15,33,0.55)] backdrop-blur`}
>
	<!-- soft full-card glow -->
	<div
		class={`pointer-events-none absolute inset-0 -z-10 ${
			background === 'solid'
				? 'bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.16),_transparent_78%)]'
				: 'bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.22),_transparent_78%)]'
		}`}
	></div>

	<div class="relative z-10">
		<!-- header block -->
		<div class="flex flex-col gap-4 pb-4 md:flex-row md:items-start md:justify-between">
			<div class="flex items-start gap-4">
				{#if featuredIconUrl}
					<img
						src={featuredIconUrl}
						alt={featuredIconAlt}
						class="h-16 w-16 rounded-2xl border border-white/15 bg-slate-900/60 object-cover shadow-[0_12px_30px_rgba(8,15,33,0.45)]"
						loading="lazy"
						decoding="async"
					/>
				{/if}

				<div class="space-y-3">
					{#if eyebrow}
						<p class="text-xs font-semibold tracking-[0.45em] text-pink-300/70 uppercase">
							{eyebrow}
						</p>
					{/if}

					<div class="flex flex-wrap items-center gap-3">
						<h1 class="text-3xl font-semibold tracking-tight text-slate-100">{title}</h1>
						{#if badge}
							<span
								class={`rounded-full border px-3 py-1 text-xs font-semibold tracking-[0.3em] uppercase ${badgeTone(
									badge.tone
								)}`}
							>
								{badge.label}
							</span>
						{/if}
					</div>

					{#if subtitle}
						<p class="max-w-2xl text-sm text-slate-300">
							{subtitle}
						</p>
					{/if}
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				{#if rightActions}
					{@render rightActions()}
				{/if}
			</div>
		</div>

		{#if leftActions || children}
			<!-- bottom band: starts just under the description -->
			<div
				class="-mx-8 mt-1 rounded-b-3xl border-t border-slate-900/70 bg-slate-950/40 px-8 pt-4 pb-3"
			>
				{#if leftActions}
					<div class="flex flex-wrap items-center gap-2">
						{@render leftActions()}
					</div>
				{/if}

				{#if children}
					<div class={leftActions ? 'mt-3' : ''}>
						{@render children()}
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>
