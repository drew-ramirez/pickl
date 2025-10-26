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
		framed?: boolean;
	}

	const assets = useCollectionAssets();

	let {
		champion = null,
		variant = 'square',
		class: className = '',
		imageClass = '',
		placeholderClass = '',
		alt = '',
		lazy = true,
		framed = true
	}: Props = $props();

	let resolvedSrc = $state<string | null>(null);
	let attemptedFallback = $state(false);

	$effect(() => {
		attemptedFallback = false;
		resolvedSrc = resolveChampionIcon(assets, champion, variant);
	});

	let computedAlt = $state('');

	$effect(() => {
		computedAlt =
			alt && alt.trim().length
				? alt
				: champion && champion.trim().length
					? `${champion} icon`
					: 'Champion icon';
	});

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

<div
	class={`relative overflow-hidden rounded ${framed ? 'border border-slate-800 bg-slate-950/60' : ''} ${className}`}
>
	{#if resolvedSrc}
		<img
			src={resolvedSrc}
			alt={computedAlt}
			loading={lazy ? 'lazy' : 'eager'}
			decoding="async"
			class={`h-full w-full object-cover ${imageClass}`}
			onerror={handleError}
		/>
	{:else}
		<div
			class={`flex h-full w-full items-center justify-center ${framed ? 'bg-slate-900/60' : 'bg-transparent'} text-xs font-semibold tracking-wide text-slate-500 uppercase ${placeholderClass}`}
		>
			{fallbackLabel()}
		</div>
	{/if}
</div>
