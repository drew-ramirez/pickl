import { get } from 'svelte/store';
import { bracket, resolved } from '$lib/stores/bracket';

import type { LiveTournamentSummary as CtrlLiveTournamentSummary } from '$lib/controllers/live-bracket-controller';

type CtrlTournamentStageSummary = CtrlLiveTournamentSummary['stages'][number];

// Internal format your BracketPreview expects
type BracketFormat = 'single' | 'double' | 'swiss';

// Loose format from live controller (could be string | null | undefined)
type LiveFormatLoose = string | null | undefined;

// ---------- helpers ----------
function deepClone<T>(v: T): T {
  try {
    // @ts-ignore structuredClone in modern runtimes
    return structuredClone(v);
  } catch {
    return JSON.parse(JSON.stringify(v));
  }
}

function normalizeFormat(fmt: LiveFormatLoose): BracketFormat {
  switch ((fmt || '').toLowerCase()) {
    case 'double-elim':
    case 'double elimination':
    case 'double':
      return 'double';
    case 'swiss':
      return 'swiss';
    default:
      return 'single';
  }
}

// Inject/merge team display names into $resolved so nameOf({ teamId }) works.
// Uses a dedicated API if your store has one, otherwise falls back to update().
function upsertResolvedTeamNames(map: Record<string, string>) {
  const anyResolved = resolved as any;

  if (typeof anyResolved.setTeamNames === 'function') {
    anyResolved.setTeamNames(map);
    return;
  }

  if (typeof anyResolved.update === 'function') {
    anyResolved.update((curr: any) => {
      const existingNames = (curr?.teamNames ?? {}) as Record<string, string>;
      const nextNames = { ...existingNames, ...map };

      const prevNameOf =
        typeof curr?.nameOf === 'function'
          ? curr.nameOf
          : (x: { teamId: string }) => nextNames[x.teamId] ?? x.teamId;

      const nameOf = (x: { teamId: string }) =>
        nextNames[x.teamId] ?? prevNameOf(x) ?? x.teamId;

      return { ...(curr ?? {}), teamNames: nextNames, nameOf };
    });
  }
}

// Replace teams in the bracket while preserving match wiring where possible.
function rebindTeams(liveTeamIds: string[], seedOrder?: string[]) {
  const ordered = seedOrder?.length ? seedOrder : liveTeamIds;

  (bracket as any).update?.((state: any) => {
    if (!state) return state;

    const oldIds: string[] = (state.teams ?? []).map((t: any) => t.id);
    const sameLength = oldIds.length === ordered.length;

    // If counts mismatch, overwrite teams; your column builders should recompute.
    if (!sameLength) {
      return {
        ...state,
        teams: ordered.map((id: string, i: number) => ({ id, seed: i + 1 })),
      };
    }

    // Map old → new IDs so existing matches keep their references.
    const map = new Map<string, string>();
    oldIds.forEach((oldId, i) => map.set(oldId, ordered[i]));

    const teams = state.teams.map((t: any, i: number) => ({
      ...t,
      id: ordered[i],
      seed: i + 1,
    }));

    const remap = (v: any) => (typeof v === 'string' ? (map.get(v) ?? v) : v);

    const rounds = Array.isArray(state.rounds)
      ? state.rounds.map((r: any) => ({
          ...r,
          matches: r.matches?.map((m: any) => ({
            ...m,
            a: remap(m.a),
            b: remap(m.b),
            winner: remap(m.winner),
          })),
        }))
      : state.rounds;

    return { ...state, teams, rounds };
  });
}

// ---------- public API ----------
export type BracketSnapshot = unknown;

export function snapshotSimulator(): BracketSnapshot {
  return deepClone(get(bracket));
}

export function restoreSimulator(snapshot: BracketSnapshot | null) {
  if (!snapshot) return;
  (bracket as any).set
    ? (bracket as any).set(snapshot)
    : (bracket as any).update?.(() => snapshot);
}

export function applyLiveToPreview(
  t: CtrlLiveTournamentSummary,
  stage: CtrlTournamentStageSummary | null | undefined,
) {
  if (!t) return;

  // 1) Format  normalize to your bracket format union
  const fmt: BracketFormat = normalizeFormat(stage?.format ?? null);
  (bracket as any).update?.((s: any) => ({ ...s, format: fmt }));

  // 2) Teams  IDs & optional seeds
  const liveIds = (t.teams ?? []).map((tm, i) => tm.id ?? `team-${i + 1}`);
  rebindTeams(liveIds, (stage as any)?.seeds);

  // 3) Names  resolved.nameOf
  const nameMap: Record<string, string> = {};
  for (const tm of t.teams ?? []) {
    if (tm?.id) nameMap[tm.id] = tm.name ?? tm.id;
  }
  upsertResolvedTeamNames(nameMap);

  // 4) Swiss payload (optional passthrough)
  if (fmt === 'swiss' && (stage as any)?.swiss) {
    (bracket as any).update?.((s: any) => ({
      ...s,
      swiss: (stage as any).swiss,
    }));
  }
}
