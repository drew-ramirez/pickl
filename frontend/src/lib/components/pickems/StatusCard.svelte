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
	const formatPercent = (value?: number) => {
		if (value === undefined || value === null || Number.isNaN(value)) return '';
		return `${Math.round(value * 100)}%`;
	};

	function chunkRows(items: LeaderEntry[]): LeaderEntry[][] {
		const rows: LeaderEntry[][] = [];
		let index = 0;
		while (index < items.length) {
			const take = Math.min(3, items.length - index);
			rows.push(items.slice(index, index + take));
			index += take;
		}
		return rows;
	}

	const visible = $derived(entries.slice(0, 5));
	const rows = $derived(chunkRows(visible));
</script>

<section class="ui-panel">
	<h3
		class="border-b border-[var(--border-default)] px-4 py-3 text-sm font-semibold text-[var(--text-default)]"
	>
		{title}
	</h3>

	{#if !entries.length}
		<p class="px-4 py-4 text-sm text-[var(--text-muted)]">No data yet.</p>
	{:else}
		<div class="px-4 pb-4">
			<div class="space-y-3">
				{#each rows as row}
					<div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
						{#each row as entry, idx}
							<div
								class="flex items-center gap-3 rounded-md border border-[var(--border-default)] bg-[var(--surface-panel-muted)]"
							>
								<div class="px-3 py-2">
									{#if entry.icon}
										<img
											src={entry.icon}
											alt={entry.label}
											class="h-10 w-10 rounded border border-[var(--border-default)] object-cover"
										/>
									{:else}
										<div
											class="flex h-10 w-10 items-center justify-center rounded border border-[var(--border-default)] bg-[var(--surface-panel-strong)] text-xs text-[var(--text-muted)]"
										>
											{idx + 1}
										</div>
									{/if}
								</div>

								<div class="min-w-0 flex-1 py-2 pr-3">
									<div class="flex items-center justify-between text-sm">
										<span class="font-medium text-[var(--text-default)]">{entry.label}</span>
										<span class="font-mono text-[var(--text-default)]">
											{typeof entry.value === 'number'
												? Number(entry.value.toFixed(2))
												: entry.value}
										</span>
									</div>
									{#if entry.subtitle}
										<p class="text-xs text-[var(--text-muted)]">{entry.subtitle}</p>
									{:else if entry.percent !== undefined}
										<p class="text-xs text-[var(--text-muted)]">
											{formatPercent(entry.percent)}
										</p>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				{/each}
			</div>
		</div>
	{/if}
</section>
