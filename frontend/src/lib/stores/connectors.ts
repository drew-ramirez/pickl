import { writable } from 'svelte/store';
import type { Match } from '$lib/types/bracket';

export interface ConnectorStore {
  matchRects: Map<string, DOMRect>;
  hoveredMatchId: string | null;
}

export interface BracketEdge {
  from: string;
  to: string;
  type?: 'winner' | 'loser';
  fromLane?: Match['lane'];
  toLane?: Match['lane'];
  fromRound?: number;
  toRound?: number;
}

export const matchRects = writable<Map<string, DOMRect>>(new Map());
export const hoveredMatchId = writable<string | null>(null);

const cloneWith = (map: Map<string, DOMRect>, id: string, rect?: DOMRect) => {
  const next = new Map(map);
  if (rect) {
    next.set(id, rect);
  } else {
    next.delete(id);
  }
  return next;
};

export function updateMatchRect(id: string, rect: DOMRect) {
  matchRects.update((current) => cloneWith(current, id, rect));
}

export function removeMatchRect(id: string) {
  matchRects.update((current) => cloneWith(current, id));
}

export function setHoveredMatch(id: string | null) {
  hoveredMatchId.set(id);
}

export function computeEdges(matches: Match[]): BracketEdge[] {
  const edges: BracketEdge[] = [];
  const matchMap = new Map(matches.map((m) => [m.id, m]));

  for (const target of matches) {
    const slots: Match['a'][] = [target.a, target.b];
    for (const slot of slots) {
      if (slot && 'from' in slot && slot.from === 'match') {
        const source = matchMap.get(slot.matchId);
        edges.push({
          from: slot.matchId,
          to: target.id,
          type: slot.winner ? 'winner' : 'loser',
          fromLane: source?.lane,
          toLane: target.lane,
          fromRound: source?.round,
          toRound: target.round,
        });
      }
    }
  }

  return edges;
}
