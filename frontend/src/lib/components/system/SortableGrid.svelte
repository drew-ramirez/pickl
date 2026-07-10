<script module lang="ts">
  export type SortDirection = 'asc' | 'desc';
  export type SortableColumn<Row extends object> = {
    key: keyof Row & string;
    label: string;
    tooltip?: string;
    align?: 'left' | 'right';
    width?: string;
    sticky?: boolean;
  };

  export type SortableCellContext<Row extends object> = {
    row: Row;
    column: SortableColumn<Row>;
    value: number | string;
    rowIndex: number;
  };
</script>

<script lang="ts" generics="Row extends object">
  import type { Snippet } from 'svelte';

  const props = $props<{
    columns: SortableColumn<Row>[];
    rows: Row[];
    accessors?: Partial<
      Record<keyof Row & string, (row: Row) => number | string>
    >;
    initialSort?: { key: keyof Row & string; direction: SortDirection };
    maxHeight?: string;
    rowKey?: (row: Row, index: number) => string | number;
    cell?: Snippet<[SortableCellContext<Row>]>;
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

  let sortKey = $state<(keyof Row & string) | ''>('');
  let sortDirection = $state<SortDirection>('asc');

  // Initialize sort once columns are known
  $effect(() => {
    if (!sortKey) {
      sortKey = props.initialSort?.key ?? firstColumnKey;
      sortDirection = props.initialSort?.direction ?? 'asc';
    }
  });

  $effect(() => {
    if (
      !columns.some((column: SortableColumn<Row>) => column.key === sortKey)
    ) {
      sortKey = columns[0]?.key ?? '';
    }
  });

  const isRight = (col: SortableColumn<Row>) =>
    (col.align ?? 'left') === 'right';
  const concreteColumnWidth = (width: string) => {
    const minmaxMatch = width.trim().match(/^minmax\(\s*([^,]+)\s*,/i);
    return minmaxMatch?.[1]?.trim() ?? width;
  };
  const columnWidth = (col: SortableColumn<Row>, index: number) =>
    concreteColumnWidth(col.width ?? (index === 0 ? '200px' : '96px'));
  const columnWidthPx = (width: string) => {
    const match = width.trim().match(/^(-?\d+(?:\.\d+)?)px$/i);
    return match ? Math.max(0, Number.parseFloat(match[1])) : 96;
  };
  const tableColumnWidths = $derived(columns.map(columnWidth));
  const tableMinWidth = $derived(
    tableColumnWidths.reduce(
      (total: number, width: string) => total + columnWidthPx(width),
      0,
    ),
  );
  const ariaSort = (key: keyof Row & string) =>
    sortKey === key
      ? sortDirection === 'asc'
        ? 'ascending'
        : 'descending'
      : 'none';

  const normalizeValue = (value: unknown): number | string => {
    if (value == null) return '--';
    if (typeof value === 'number' || typeof value === 'string') return value;
    return String(value);
  };

  const valueFor = (row: Row, key: keyof Row & string) => {
    const accessor = accessors[key];
    return normalizeValue(accessor ? accessor(row) : row[key]);
  };

  const sortedRows = $derived([...rows].sort(compareRows));

  function compareRows(a: Row, b: Row) {
    if (!sortKey) return 0;
    const A = valueFor(a, sortKey);
    const B = valueFor(b, sortKey);
    const order = sortDirection === 'desc' ? -1 : 1;

    if (typeof A === 'string' && typeof B === 'string') {
      return A.localeCompare(B) * order;
    }

    const nA = typeof A === 'number' && Number.isFinite(A) ? A : 0;
    const nB = typeof B === 'number' && Number.isFinite(B) ? B : 0;
    return (nA - nB) * order;
  }

  function toggleSort(key: keyof Row & string) {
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
  class="relative isolate overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)]"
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
      <thead
        class="text-xs text-[var(--text-muted)] shadow-[0_10px_18px_rgba(0,0,0,0.4)]"
      >
        <tr>
          {#each columns as column (column.key)}
            {@const sticky =
              column.sticky ??
              (stickyFirstColumn && column.key === firstColumnKey)}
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
                } ${sortKey === column.key ? 'text-[var(--color-accent)]' : 'hover:text-[var(--text-inverse)]'}`}
                onclick={() => toggleSort(column.key)}
                title={column.tooltip}
                aria-label={column.tooltip
                  ? `Sort by ${column.tooltip}`
                  : `Sort by ${column.label}`}
              >
                <span class="truncate">{column.label}</span>
                <span
                  class="inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center"
                >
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
              {@const sticky =
                column.sticky ??
                (stickyFirstColumn && column.key === firstColumnKey)}
              {@const right = isRight(column)}
              {#if column.key === firstColumnKey}
                <th
                  scope="row"
                  class={`sortable-grid-body-cell overflow-hidden border-b border-[var(--border-default)] px-4 py-2 whitespace-nowrap text-[var(--text-default)] transition ${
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
                      rowIndex,
                    })}
                  {:else}
                    {valueFor(row, column.key)}
                  {/if}
                </th>
              {:else}
                <td
                  class={`sortable-grid-body-cell overflow-hidden border-b border-[var(--border-default)] px-4 py-2 whitespace-nowrap text-[var(--text-muted)] transition ${
                    right ? 'text-right tabular-nums' : 'text-left'
                  } ${
                    sticky
                      ? 'sortable-grid-sticky-cell sticky left-0 z-[30] border-r border-[var(--border-default)] text-[var(--text-default)]'
                      : ''
                  }`}
                >
                  {#if cell}
                    {@render cell({
                      row,
                      column,
                      value: valueFor(row, column.key),
                      rowIndex,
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
