<script lang="ts">
	type LeaderEntry = {
		label: string;
		value: number | string;
		percent?: number;
		icon?: string | null;
		subtitle?: string;
	};

	const props = $props<{
		title: string;
		entries?: LeaderEntry[];
	}>();

	const title = $derived(props.title);
	const entries = $derived(props.entries ?? []);

	const borderClasses = [
		'border-amber-400', // gold
		'border-zinc-300',  // silver
		'border-amber-700'  // bronze
	];

	const formatPercent = (value?: number) => {
		if (value === undefined || value === null || Number.isNaN(value)) return '';
		return `${Math.round(value * 100)}%`;
	};

	function chunkRows(items: LeaderEntry[]): LeaderEntry[][] {
		const rows: LeaderEntry[][] = [];
		let i = 0;

		while (i < items.length) {
			const take = Math.min(3, items.length - i);
			rows.push(items.slice(i, i + take));
			i += take;
		}

		return rows;
	}
</script>

<div class="rounded-2xl border border-slate-900/70 bg-slate-900/40 px-4 py-4 shadow-lg shadow-black/20">
	<h3 class="mb-3 text-sm font-semibold tracking-[0.2em] text-slate-400 uppercase">
		{title}
	</h3>

	{#if !entries.length}
		<p class="text-sm text-slate-500">no data yet.</p>
	{:else}
		{@const visible = entries.slice(0, 5)}
		{@const rows = chunkRows(visible)}

		<div class="space-y-3">
			{#each rows as row}
				<div
					class="grid w-full gap-3"
					style:grid-template-columns={`repeat(${row.length}, minmax(0, 1fr))`}
				>
					{#each row as entry}
						{@const globalIndex = visible.indexOf(entry)}
						{@const border =
							globalIndex === 0
								? borderClasses[0]
								: globalIndex === 1
									? borderClasses[1]
									: globalIndex === 2
										? borderClasses[2]
										: 'border-slate-800'}

						<div class={`flex items-center gap-3 rounded-xl border ${border} bg-slate-950/40 px-3 py-2`}>
							{#if entry.icon}
								<img
									src={entry.icon}
									alt={entry.label}
									class="h-10 w-10 rounded-lg object-cover"
									loading="lazy"
								/>
							{:else}
								<div class="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-xs text-slate-400">
									{globalIndex + 1}
								</div>
							{/if}

							<div class="flex-1">
								<div class="flex items-center justify-between text-sm text-slate-200">
									<span class="font-semibold">{entry.label}</span>
									<span class="font-mono text-slate-100">
										{typeof entry.value === 'number'
											? Number(entry.value.toFixed(2))
											: entry.value}
									</span>
								</div>

								{#if entry.subtitle}
									<p class="text-xs text-slate-500">
										{entry.subtitle}
									</p>
								{:else if entry.percent !== undefined}
									<p class="text-xs text-slate-500">
										{formatPercent(entry.percent)}
									</p>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{/if}
</div>
