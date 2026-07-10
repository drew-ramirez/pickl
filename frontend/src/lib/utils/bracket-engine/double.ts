import { id, roundsFor, seedTeams, toBo, nextPow2 } from './utils';
import type { Match, Team } from '$lib/types/bracket';
import type { ConfigState } from '$lib/types/bracket';

export function generateDouble(
  teams: Team[],
  cfg: ConfigState,
): { matches: Match[]; rounds: number } {
  const slots = seedTeams(teams);
  const size = nextPow2(teams.length);
  const wbRounds = roundsFor(size); // winners/upper rounds = log2(size)

  const matches: Match[] = [];
  const wbByRound: string[][] = [];

  // ===== Winners (Upper) Bracket =====
  // WB R1
  const boR1 = toBo(cfg.bestOfByRound[1] ?? cfg.seriesDefault);
  const wb1: string[] = [];
  for (let i = 0; i < size; i += 2) {
    const mid = id('WB', 1, i / 2 + 1);
    matches.push({
      id: mid,
      round: 1,
      lane: 'upper',
      bo: boR1,
      a: slots[i] ? { teamId: slots[i]!.id } : { teamId: 'BYE' },
      b: slots[i + 1] ? { teamId: slots[i + 1]!.id } : { teamId: 'BYE' },
    });
    wb1.push(mid);
  }
  wbByRound.push(wb1);

  // WB R2..Final
  for (let r = 2; r <= wbRounds; r++) {
    const prev = wbByRound[r - 2];
    const cur: string[] = [];
    const bo = toBo(cfg.bestOfByRound[r] ?? cfg.seriesDefault);
    for (let i = 0; i < prev.length; i += 2) {
      const mid = id('WB', r, i / 2 + 1);
      matches.push({
        id: mid,
        round: r,
        lane: 'upper',
        bo,
        a: { from: 'match', matchId: prev[i], winner: true },
        b: { from: 'match', matchId: prev[i + 1], winner: true },
      });
      cur.push(mid);
    }
    wbByRound.push(cur);
  }

  // ===== Losers (Lower) Bracket =====
  // Helper: how many LB matches per round
  // count(r) = 2^(wbRounds - 1 - ceil(r/2)), r = 1..2*(wbRounds-1)
  const lbRounds = 2 * (wbRounds - 1);
  const lbCounts: number[] = [];
  for (let r = 1; r <= lbRounds; r++) {
    const p = wbRounds - 1 - Math.ceil(r / 2);
    lbCounts.push(Math.max(1, 1 << Math.max(0, p)));
  }

  const lbByRound: string[][] = [];

  // LB R1: pair losers from WB R1 (adjacent WB matches)
  {
    const cur: string[] = [];
    const count = lbCounts[0]; // should be wb1.length / 2
    const bo = toBo(cfg.seriesDefault);
    for (let i = 0; i < count; i++) {
      const leftWB = wbByRound[0][i * 2];
      const rightWB = wbByRound[0][i * 2 + 1];
      const mid = id('LB', 1, i + 1);
      matches.push({
        id: mid,
        round: 1,
        lane: 'lower',
        bo,
        a: { from: 'match', matchId: leftWB, winner: false },
        b: { from: 'match', matchId: rightWB, winner: false },
      });
      cur.push(mid);
    }
    lbByRound.push(cur);
  }

  // LB R2..LB end
  for (let r = 2; r <= lbRounds; r++) {
    const prev = lbByRound[r - 2];
    const cur: string[] = [];
    const nearEnd = r >= lbRounds - 1;
    const bo = toBo(
      nearEnd ? (cfg.bestOfByRound[wbRounds] ?? 'bo5') : cfg.seriesDefault,
    );

    const isEven = r % 2 === 0;
    if (isEven) {
      // Even LB round: inject losers from WB round ceil(r/2)
      const wbIdx = Math.ceil(r / 2) - 1; // 0-based index into wbByRound
      const wbLosersFrom = wbByRound[wbIdx];

      // Sanity: lengths should match
      const mCount = lbCounts[r - 1];
      for (let i = 0; i < mCount; i++) {
        const mid = id('LB', r, i + 1);
        matches.push({
          id: mid,
          round: r,
          lane: 'lower',
          bo,
          a: { from: 'match', matchId: prev[i], winner: true },
          b: { from: 'match', matchId: wbLosersFrom[i], winner: false },
        });
        cur.push(mid);
      }
    } else {
      // Odd LB round (>=3): pair prior LB winners
      for (let i = 0; i < prev.length; i += 2) {
        const mid = id('LB', r, i / 2 + 1);
        matches.push({
          id: mid,
          round: r,
          lane: 'lower',
          bo,
          a: { from: 'match', matchId: prev[i], winner: true },
          b: { from: 'match', matchId: prev[i + 1], winner: true },
        });
        cur.push(mid);
      }
    }
    lbByRound.push(cur);
  }

  // ===== Grand Final =====
  const gfId = id('GF', 1, 1);
  // Use the WB final round's best-of if provided, else seriesDefault
  const gfBo = toBo(cfg.bestOfByRound[wbRounds] ?? cfg.seriesDefault);
  matches.push({
    id: gfId,
    round: 1,
    lane: 'finals',
    bo: gfBo,
    a: { from: 'match', matchId: wbByRound[wbRounds - 1][0], winner: true },
    b: { from: 'match', matchId: lbByRound[lbRounds - 1][0], winner: true },
  });

  return { matches, rounds: wbRounds };
}
