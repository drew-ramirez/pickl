<script lang="ts">
	import type { Match } from '$lib/types/bracket';
	import MatchCard from './MatchCard.svelte';
	import type { SwissBucketStatus } from '$lib/utils/swissLayout';

	export let title: string;
	export let matches: Match[] = [];
	export let status: SwissBucketStatus = 'neutral';
	export let ariaLabel: string | undefined = undefined;
	export let editable = true;

	const statusTones: Record<SwissBucketStatus, { container: string; chip: string; label: string }> =
		{
			neutral: {
				container: 'border-white/10 bg-white/[0.02]',
				chip: 'bg-white/[0.08] text-white/70',
				label: 'text-white/70'
			},
			advances: {
				container: 'border-[#4061ff]/45 bg-[#4061ff]/12',
				chip: 'bg-[#4061ff] text-white',
				label: 'text-white'
			},
			eliminated: {
				container: 'border-[#ff6262]/35 bg-[#ff6262]/12',
				chip: 'bg-[#ff6262] text-white',
				label: 'text-white'
			}
		};

	const statusLabel: Record<SwissBucketStatus, string | undefined> = {
		neutral: undefined,
		advances: 'Advances',
		eliminated: 'Eliminated'
	};

	$: tone = statusTones[status];
	$: label = ariaLabel ?? `Round bucket ${title}`;
	$: recordLabel = title.split(' ')[0] ?? title;
	$: metaLabel = statusLabel[status];
</script>

<section
	class={`flex flex-col gap-1.5 rounded-lg border px-2.5 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.22)] backdrop-blur-sm ${tone.container}`}
	aria-label={label}
	role="list"
>
	<header class="flex items-center justify-between gap-2">
		<div
			class={`flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] uppercase lg:text-[11px] lg:tracking-[0.22em] ${tone.label}`}
		>
			<span
				class={`rounded-full px-2 py-[2px] text-[10px] font-semibold tracking-[0.12em] lg:tracking-[0.32em] ${tone.chip}`}
			>
				{recordLabel}
			</span>
			{#if metaLabel}
				<span class="hidden text-[10px] tracking-[0.2em] text-white/40 uppercase lg:inline">
					{metaLabel}
				</span>
			{/if}
		</div>
	</header>

	<div class="flex flex-col gap-1.5" role="list">
		{#each matches as match (match.id)}
			<MatchCard {match} variant="swiss" showFooter={false} {editable} />
		{/each}
	</div>
</section>
