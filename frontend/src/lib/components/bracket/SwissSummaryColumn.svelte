<script lang="ts">
	export let title: string;
	export let subtitle: string | undefined = undefined;
	export let teams: string[] = [];
	export let accent: 'advances' | 'eliminated';
	export let ariaLabel: string | undefined = undefined;

	const accentTokens = {
		advances: {
			heading: 'text-white',
			chip: 'bg-[#4061ff]/15 text-white/90 border border-[#4061ff]/40',
			empty: 'text-white/40'
		},
		eliminated: {
			heading: 'text-white/85',
			chip: 'bg-white/[0.07] text-white/75 border border-white/10',
			empty: 'text-white/35'
		}
	};

	const tokens = accentTokens[accent];

	const initialFor = (name: string) => {
		const trimmed = name?.trim();
		if (!trimmed) return '?';
		const letter = trimmed.replace(/[^A-Za-z0-9]/g, '').charAt(0);
		return letter ? letter.toUpperCase() : trimmed.charAt(0).toUpperCase();
	};

	$: label = ariaLabel ?? (subtitle ? `${title} ${subtitle}` : title);
</script>

<section
	class="flex w-full flex-col gap-2.5 rounded-xl border border-white/10 bg-black/35 px-2.5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-sm"
	aria-label={label}
>
	<header class="space-y-0.5">
		<h3 class={`text-[11px] font-semibold tracking-[0.32em] uppercase ${tokens.heading}`}>
			{title}
		</h3>
		{#if subtitle}
			<p class="text-[11px] tracking-[0.24em] text-white/40 uppercase">{subtitle}</p>
		{/if}
	</header>

	<ul class="flex flex-col gap-1.5" role="list">
		{#if teams.length}
			{#each teams as team, i (team + i)}
				<li
					class={`flex h-7 items-center gap-2 rounded-full px-2.5 text-xs font-medium tracking-[0.16em] uppercase transition ${tokens.chip}`}
					role="listitem"
				>
					<span
						class="flex h-4 w-4 items-center justify-center rounded-[4px] bg-white/20 text-[10px] font-semibold text-white/90"
					>
						{initialFor(team)}
					</span>
					<span class="truncate">{team}</span>
				</li>
			{/each}
		{:else}
			<li
				class={`h-7 rounded-full px-2.5 text-xs leading-7 tracking-[0.16em] uppercase ${tokens.empty}`}
				role="listitem"
			>
				Pending results
			</li>
		{/if}
	</ul>
</section>
