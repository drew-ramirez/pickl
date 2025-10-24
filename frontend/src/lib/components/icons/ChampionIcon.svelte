<script lang="ts">
	import { useCollectionAssets } from '$lib/stores/collections';
	import { resolveChampionIcon } from '$lib/utils/asset-resolver';

	interface Props {
		champion?: string | null;
		variant?: 'square' | 'tile' | string;
		class?: string;
		imageClass?: string;
		placeholderClass?: string;
		alt?: string;
		lazy?: boolean;
	}

	const assets = useCollectionAssets();

	let {
		champion = null,
		variant = 'square',
		class: className = '',
		imageClass = '',
		placeholderClass = '',
		alt = '',
		lazy = true
	}: Props = $props();

	let resolvedSrc: string | null = null;
	let attemptedFallback = false;

	$: resolvedSrc = resolveChampionIcon(assets, champion, variant);

	$: computedAlt =
		alt && alt.trim().length
			? alt
			: champion && champion.trim().length
				? `${champion} icon`
				: 'Champion icon';

	const fallbackLabel = () => {
		if (!champion || typeof champion !== 'string' || !champion.trim().length) {
			return '?';
		}
		return champion
			.trim()
			.split(/\s+/)
			.map((segment) => segment.charAt(0).toUpperCase())
			.join('')
			.slice(0, 2);
	};

	const handleError = () => {
		if (attemptedFallback) {
			resolvedSrc = null;
			return;
		}

		attemptedFallback = true;
		const fallbackVariant = variant === 'square' ? 'tile' : 'square';
		const fallback = resolveChampionIcon(assets, champion, fallbackVariant);
		resolvedSrc = fallback ?? null;
	};
</script>

<div class={`relative overflow-hidden rounded border border-slate-800 bg-slate-950/60 ${className}`}>
	{#if resolvedSrc}
		<img
			src={resolvedSrc}
			alt={computedAlt}
			loading={lazy ? 'lazy' : 'eager'}
			decoding="async"
			class={`h-full w-full object-cover ${imageClass}`}
			on:error={handleError}
		/>
	{:else}
		<div
			class={`flex h-full w-full items-center justify-center bg-slate-900/60 text-xs font-semibold uppercase tracking-wide text-slate-500 ${placeholderClass}`}
		>
			{fallbackLabel()}
		</div>
	{/if}
</div>
