import { derived, writable } from 'svelte/store';
import type { Match } from '$lib/types/bracket';
import { columns } from './bracket';

type Lane = 'upper' | 'lower' | 'finals' | undefined;
type LaneKey = 'upper' | 'lower' | 'finals' | 'wb';
export type ColumnKey = `${LaneKey}:${number}`;

const laneKey = (lane: Lane): LaneKey => {
  if (lane === 'upper' || lane === 'lower' || lane === 'finals') return lane;
  return 'wb';
};

const toKey = (lane: Lane, round: number): ColumnKey =>
  `${laneKey(lane)}:${round}`;

const normalizeLane = (lane: string | undefined): Lane => {
  if (lane === 'upper' || lane === 'lower' || lane === 'finals') return lane;
  return undefined;
};

export interface ColumnState {
  key: ColumnKey;
  title: string;
  lane: Lane;
  round: number;
  matches: Match[];
  collapsed: boolean;
  alignIndex: number | null;
}

export type VisibleColumn = ColumnState & {
  collapsed: false;
  alignIndex: number;
};

export const collapsedColumns = writable<Record<ColumnKey, boolean>>({});

export const columnStates = derived(
  [columns, collapsedColumns],
  ([$columns, $collapsed]) => {
    const laneCounters = new Map<LaneKey, number>();

    return $columns.map<ColumnState>((col) => {
      const lane = normalizeLane(col.lane);
      const key = toKey(lane, col.round);
      const collapsed = Boolean($collapsed[key]);

      let alignIndex: number | null = null;
      if (!collapsed) {
        const lKey = laneKey(lane);
        const current = laneCounters.get(lKey) ?? 0;
        alignIndex = current;
        laneCounters.set(lKey, current + 1);
      }

      return {
        title: col.title,
        lane,
        round: col.round,
        matches: col.matches,
        key,
        collapsed,
        alignIndex,
      };
    });
  },
);

export const visibleColumns = derived(columnStates, ($states) =>
  $states.filter(
    (col): col is VisibleColumn => !col.collapsed && col.alignIndex !== null,
  ),
);

export function setColumnCollapsed(key: ColumnKey, value: boolean) {
  collapsedColumns.update((map) => {
    const next = { ...map };
    if (value) {
      next[key] = true;
    } else {
      delete next[key];
    }
    return next;
  });
}

export function toggleColumnCollapse(key: ColumnKey) {
  collapsedColumns.update((map) => {
    const next = { ...map };
    if (next[key]) {
      delete next[key];
    } else {
      next[key] = true;
    }
    return next;
  });
}

export function resetCollapsedColumns() {
  collapsedColumns.set({});
}
