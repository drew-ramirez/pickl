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

	let sortKey = $state('');
	let sortDirection = $state<SortDirection>('asc');

	// Initialize sort once columns are known
	$effect(() => {
		if (!sortKey) {
			sortKey = props.initialSort?.key ?? firstColumnKey;
			sortDirection = props.initialSort?.direction ?? 'asc';
		}
	});

	$effect(() => {
		if (!columns.some((c: Column) => c.key === sortKey)) {
			sortKey = columns[0]?.key ?? '';
		}
	});

	const isRight = (col: Column) => (col.align ?? 'left') === 'right';
	const concreteColumnWidth = (width: string) => {
		const minmaxMatch = width.trim().match(/^minmax\(\s*([^,]+)\s*,/i);
		return minmaxMatch?.[1]?.trim() ?? width;
	};
	const columnWidth = (col: Column, index: number) =>
		concreteColumnWidth(col.width ?? (index === 0 ? '200px' : '96px'));
	const columnWidthPx = (width: string) => {
		const match = width.trim().match(/^(-?\d+(?:\.\d+)?)px$/i);
		return match ? Math.max(0, Number.parseFloat(match[1])) : 96;
	};
	const tableColumnWidths = $derived(columns.map(columnWidth));
	const tableMinWidth = $derived(
		tableColumnWidths.reduce((total: number, width: string) => total + columnWidthPx(width), 0)
	);
	const ariaSort = (key: string) =>
		sortKey === key ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none';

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

<div
	class="relative isolate overflow-hidden rounded-[8px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)]"
>
	<div
		class="scrollbar-theme relative isolate overflow-auto bg-[var(--surface-card)]"
		style={`max-height:${maxHeight}`}
	>
		<table
			class="relative z-0 border-separate border-spacing-0 text-sm"
			style={`width:max(100%, ${tableMinWidth}px); table-layout:fixed`}
		>
			<colgroup>
				{#each tableColumnWidths as width}
					<col style={`width:${width}`} />
				{/each}
			</colgroup>
			<thead class="text-xs text-white/60 shadow-[0_10px_18px_rgba(0,0,0,0.4)]">
				<tr>
					{#each columns as column (column.key)}
						{@const sticky = column.sticky ?? (stickyFirstColumn && column.key === firstColumnKey)}
						<th
							scope="col"
							aria-sort={ariaSort(column.key)}
							class={`section-header sticky top-0 z-[30] overflow-hidden border-b border-[var(--border-strong)] px-4 py-3 ${
								isRight(column) ? 'text-right' : 'text-left'
							} ${column.key !== firstColumnKey ? 'tabular-nums' : ''} ${
								sticky
									? 'sortable-grid-header-sticky relative left-0 z-[50] border-r border-[var(--border-default)]'
									: ''
							}`}
						>
							<button
								type="button"
								class={`group inline-flex w-full items-center gap-1 text-xs font-semibold tracking-tight transition ${
									isRight(column) ? 'justify-end' : 'justify-start'
								} ${sortKey === column.key ? 'text-[var(--color-accent)]' : 'hover:text-white'}`}
								onclick={() => toggleSort(column.key)}
								title={column.tooltip}
								aria-label={column.tooltip ? `Sort by ${column.tooltip}` : `Sort by ${column.label}`}
							>
								<span class="truncate">{column.label}</span>
								<span class="inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center">
									<svg
										class={`h-full w-full transition-all ${
											sortDirection === 'desc' ? '' : 'rotate-180'
										} ${sortKey === column.key ? 'text-[var(--color-accent)] opacity-100' : 'text-white opacity-0 group-hover:opacity-50'}`}
										viewBox="0 0 12 12"
										aria-hidden="true"
									>
										<path d="M6 9 2 3h8L6 9z" fill="currentColor" />
									</svg>
								</span>
							</button>
						</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each sortedRows as row, rowIndex (rowKey ? rowKey(row, rowIndex) : rowIndex)}
					<tr class="sortable-grid-row group">
						{#each columns as column (column.key)}
							{@const sticky = column.sticky ?? (stickyFirstColumn && column.key === firstColumnKey)}
							{@const right = isRight(column)}
							{#if column.key === firstColumnKey}
								<th
									scope="row"
									class={`sortable-grid-body-cell overflow-hidden border-b border-[var(--border-default)] px-4 py-2 whitespace-nowrap text-white transition ${
										right ? 'text-right tabular-nums' : 'text-left'
									} ${
										sticky
											? 'sortable-grid-sticky-cell sticky left-0 z-[30] border-r border-[var(--border-default)]'
											: ''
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
								</th>
							{:else}
								<td
									class={`sortable-grid-body-cell overflow-hidden border-b border-[var(--border-default)] px-4 py-2 whitespace-nowrap text-white/68 transition ${
										right ? 'text-right tabular-nums' : 'text-left'
									} ${
										sticky
											? 'sortable-grid-sticky-cell sticky left-0 z-[30] border-r border-[var(--border-default)] text-white'
											: ''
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
								</td>
							{/if}
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	.sortable-grid-row {
		--sortable-grid-row-bg: var(--surface-card);
	}

	.sortable-grid-row:hover {
		--sortable-grid-row-bg: color-mix(
			in srgb,
			var(--surface-card) 92%,
			var(--color-accent) 8%
		);
	}

	.sortable-grid-body-cell {
		background: var(--sortable-grid-row-bg);
	}

	.sortable-grid-sticky-cell,
	.sortable-grid-header-sticky {
		isolation: isolate;
	}

	.sortable-grid-sticky-cell::after,
	.sortable-grid-header-sticky::after {
		content: '';
		position: absolute;
		top: 0;
		right: -8px;
		bottom: 0;
		width: 8px;
		pointer-events: none;
	}

	.sortable-grid-sticky-cell::after {
		background: var(--sortable-grid-row-bg);
		box-shadow: 6px 0 12px rgba(0, 0, 0, 0.18);
	}

	.sortable-grid-header-sticky::after {
		background: var(--gradient-section-header), var(--surface-panel-muted);
		box-shadow: 6px 0 12px rgba(0, 0, 0, 0.22);
	}
</style>
