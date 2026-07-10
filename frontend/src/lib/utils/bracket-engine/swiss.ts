import { id, toBo } from './utils';
import type {
  Match,
  Team,
  ConfigState,
  SwissState,
  RecordKey,
} from '$lib/types/bracket';

const byRecord = (a: any, b: any) => b.wins - a.wins || b.omw - a.omw;

//  R1–R2 Bo1, R3–R5 Bo3 (overridable via cfg.bestOfByRound[round])
function swissBestOf(round: number, cfg: ConfigState): 1 | 3 | 5 {
  const fallback = round <= 2 ? 'bo1' : 'bo3';
  return toBo((cfg.bestOfByRound[round] ?? fallback) as any) as 1 | 3 | 5;
}

export function initSwiss(
  teams: Team[],
  rounds: number,
  _cfg: ConfigState,
): SwissState {
  return {
    round: 1,
    maxRounds: rounds,
    pairings: [],
    standings: teams.map((t) => ({ teamId: t.id, wins: 0, losses: 0, omw: 0 })),
    history: Object.fromEntries(teams.map((t) => [t.id, new Set<string>()])),
    advanced: [],
    eliminated: [],
  };
}

function bucketsForRound(round: number): RecordKey[] {
  switch (round) {
    case 1:
      return ['0-0'];
    case 2:
      return ['1-0', '0-1'];
    case 3:
      return ['2-0', '1-1', '0-2'];
    case 4:
      return ['2-1', '1-2'];
    default:
      return ['2-2']; // round 5+
  }
}

function pairBucket(
  list: Array<{ teamId: string }>,
  round: number,
  recordLane: RecordKey,
  state: SwissState,
  bo: 1 | 3 | 5,
): Match[] {
  const used = new Set<string>();
  const pairs: Match[] = [];

  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (!a || used.has(a.teamId)) continue;

    let opp = -1;

    // prefer a non-rematch
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!b || used.has(b.teamId)) continue;
      if (!state.history[a.teamId]?.has(b.teamId)) {
        opp = j;
        break;
      }
    }
    // fallback: allow rematch if we must
    if (opp === -1) {
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b || used.has(b.teamId)) continue;
        opp = j;
        break;
      }
    }

    if (opp === -1) {
      used.add(a.teamId);
      pairs.push({
        id: id('SW', round, pairs.length + 1),
        round,
        bo,
        lane: 'swiss',
        bucket: recordLane,
        a: { teamId: a.teamId },
        b: { teamId: 'BYE' },
      });
    } else {
      const b = list[opp];
      used.add(a.teamId);
      used.add(b.teamId);
      pairs.push({
        id: id('SW', round, pairs.length + 1),
        round,
        bo,
        lane: 'swiss',
        bucket: recordLane,
        a: { teamId: a.teamId },
        b: { teamId: b.teamId },
      });
    }
  }

  return pairs;
}

export function pairSwiss(state: SwissState, cfg: ConfigState): SwissState {
  const round = state.round;
  const bo = swissBestOf(round, cfg);

  // standings sorted by record then OMW
  const standingsSorted = [...state.standings].sort(byRecord);

  // bucket by current record; skip teams already advanced/eliminated
  const buckets = new Map<string, { teamId: string }[]>();
  for (const s of standingsSorted) {
    if (s.wins >= 3 || s.losses >= 3) continue;
    const key = `${s.wins}-${s.losses}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push({ teamId: s.teamId });
  }

  const wanted = bucketsForRound(round);
  const out: Match[] = [];

  for (const lane of wanted) {
    const list = buckets.get(lane) ?? [];
    out.push(...pairBucket(list, round, lane, state, bo));
  }

  return { ...state, pairings: out };
}

export function reportSwiss(state: SwissState, match: Match): SwissState {
  if (!match.result || !match.result.winner) return state;

  const aId = 'teamId' in match.a ? match.a.teamId : 'TBD';
  const bId = 'teamId' in match.b ? match.b.teamId : 'TBD';
  const aWin = match.result.winner === 'a';

  const inc = (id: string, d: { w?: number; l?: number }) => {
    const row = state.standings.find((s) => s.teamId === id);
    if (!row) return;
    if (d.w) row.wins += d.w;
    if (d.l) row.losses += d.l;
  };

  if (aId !== 'BYE' && bId !== 'BYE') {
    state.history[aId]?.add(bId);
    state.history[bId]?.add(aId);
    aWin
      ? (inc(aId, { w: 1 }), inc(bId, { l: 1 }))
      : (inc(bId, { w: 1 }), inc(aId, { l: 1 }));
  } else if (aId !== 'BYE') {
    inc(aId, { w: 1 });
  } else if (bId !== 'BYE') {
    inc(bId, { w: 1 });
  }

  // recompute simple OMW (win%) - replace with true OMW if desired
  for (const row of state.standings) {
    row.omw = row.wins / Math.max(1, row.wins + row.losses);
  }

  // optional ribbons
  state.advanced = state.standings
    .filter((s) => s.wins >= 3)
    .map((s) => s.teamId);
  state.eliminated = state.standings
    .filter((s) => s.losses >= 3)
    .map((s) => s.teamId);

  return state;
}
