<script lang="ts">
	import type { Snippet } from 'svelte';

	type SortDirection = 'asc' | 'desc';
	type Column = {
		key: string;
		label: string;
		tooltip?: string;
		align?: 'left' | 'right';
		width?: string;
		sticky?: boolean;
	};

	type CellContext = {
		row: any;
		column: Column;
		value: any;
		rowIndex: number;
	};

	const props = $props<{
		columns: Column[];
		rows: any[];
		accessors: Record<string, (row: any) => number | string>;
		initialSort?: { key: string; direction: SortDirection };
		maxHeight?: string;
		rowKey?: (row: any, index: number) => string | number;
		cell?: Snippet<[CellContext]>;
		stickyFirstColumn?: boolean;
	}>();

	const columns = $derived(props.columns ?? []);
	const rows = $derived(props.rows ?? []);
	const accessors = $derived(props.accessors ?? {});
	const cell = $derived(props.cell);
	const rowKey = $derived(props.rowKey);
	const maxHeight = $derived(props.maxHeight ?? '82vh');
	const stickyFirstColumn = $derived(props.stickyFirstColumn ?? true);

	const firstColumnKey = $derived(columns[0]?.key ?? '');
	const defaultInitialSort = $derived<{ key: string; direction: SortDirection }>({
		key: props.initialSort?.key ?? firstColumnKey,
		direction: props.initialSort?.direction ?? 'asc'
	});

	let sortKey = $state(defaultInitialSort.key);
	let sortDirection = $state<SortDirection>(defaultInitialSort.direction);

	$effect(() => {
		if (!columns.some((c: Column) => c.key === sortKey)) {
			sortKey = columns[0]?.key ?? '';
		}
	});

	const isRight = (col: Column) => (col.align ?? 'left') === 'right';
	const columnTemplate = $derived(
		columns
			.map((col: Column, i: number) => col.width ?? (i === 0 ? '200px' : 'minmax(84px,1fr)'))
			.join(' ')
	);

	const valueFor = (row: any, key: string) => {
		const accessor = accessors[key];
		const value = accessor ? accessor(row) : row?.[key];
		return value ?? '--';
	};

	const sortedRows = $derived([...rows].sort(compareRows));

	function compareRows(a: any, b: any) {
		const accessor = accessors[sortKey] ?? ((row: any) => row?.[sortKey]);
		const A = accessor ? accessor(a) : null;
		const B = accessor ? accessor(b) : null;
		const order = sortDirection === 'desc' ? -1 : 1;

		if (typeof A === 'string' && typeof B === 'string') {
			return A.localeCompare(B) * order;
		}

		const nA = typeof A === 'number' && Number.isFinite(A) ? A : 0;
		const nB = typeof B === 'number' && Number.isFinite(B) ? B : 0;
		return (nA - nB) * order;
	}

	function toggleSort(key: string) {
		if (!key) return;
		if (sortKey === key) {
			sortDirection = sortDirection === 'desc' ? 'asc' : 'desc';
		} else {
			sortKey = key;
			sortDirection = 'desc';
		}
	}
</script>

<div class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30 shadow-lg shadow-slate-950/50">
	<div class="scrollbar-theme overflow-auto" style={`max-height:${maxHeight}`}>
		<!-- HEADER -->
		<div
			class="sticky top-0 z-20 bg-slate-950 text-xs tracking-wide text-slate-400 uppercase"
			style={`--cols:${columnTemplate}`}
		>
			<div class="grid [grid-template-columns:var(--cols)]">
				{#each columns as column, i}
					{@const sticky = column.sticky ?? (stickyFirstColumn && column.key === firstColumnKey)}
					<div
						class={`px-4 py-3 ${isRight(column) ? 'text-right' : 'text-left'} ${column.key !== firstColumnKey ? 'tabular-nums' : ''} ${
							sticky ? 'sticky left-0 z-30 bg-slate-950' : ''
						}`}
					>
						<button
							type="button"
							class={`group inline-flex w-full items-center gap-1 text-xs font-semibold tracking-tight transition ${
								isRight(column) ? 'justify-end' : 'justify-start'
							} ${sortKey === column.key ? 'text-slate-200' : 'hover:text-slate-200'}`}
							on:click={() => toggleSort(column.key)}
							title={column.tooltip}
							aria-label={column.tooltip ? `Sort by ${column.tooltip}` : `Sort by ${column.label}`}
						>
							<span class="whitespace-nowrap">{column.label}</span>
							<span class="inline-flex h-2.5 w-2.5 items-center justify-center">
								<svg
									class={`h-full w-full text-slate-300 transition-all ${
										sortDirection === 'desc' ? '' : 'rotate-180'
									} ${sortKey === column.key ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`}
									viewBox="0 0 12 12"
									aria-hidden="true"
								>
									<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
								</svg>
							</span>
						</button>
					</div>
				{/each}
			</div>
		</div>

		<!-- BODY -->
		<div
			class="divide-y divide-slate-900/60 bg-slate-950/30"
			style={`--cols:${columnTemplate}`}
		>
			{#each sortedRows as row, rowIndex (rowKey ? rowKey(row, rowIndex) : rowIndex)}
				<div class="grid [grid-template-columns:var(--cols)] transition hover:bg-slate-900/40">
					{#each columns as column}
						{@const sticky = column.sticky ?? (stickyFirstColumn && column.key === firstColumnKey)}
						{@const right = isRight(column)}
						<div
							class={`px-4 py-2 whitespace-nowrap ${right ? 'text-right tabular-nums' : 'text-left'} ${
								sticky
									? 'sticky left-0 z-10 border-r border-slate-900/70 bg-slate-950/90 text-slate-200'
									: 'text-slate-300'
							}`}
						>
							{#if cell}
								{@render cell({
									row,
									column,
									value: valueFor(row, column.key),
									rowIndex
								})}
							{:else}
								{valueFor(row, column.key)}
							{/if}
						</div>
					{/each}
				</div>
			{/each}
		</div>
	</div>
</div>
