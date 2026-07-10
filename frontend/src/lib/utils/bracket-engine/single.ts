import { id, roundsFor, seedTeams, toBo, nextPow2 } from './utils';
import type { Match, Team } from '$lib/types/bracket';
import type { ConfigState } from '$lib/types/bracket';

export function generateSingle(
  teams: Team[],
  cfg: ConfigState,
): { matches: Match[]; rounds: number } {
  const slots = seedTeams(teams);
  const size = nextPow2(teams.length);
  const rounds = roundsFor(size);

  const matches: Match[] = [];

  // round 1
  const bo1 = toBo(cfg.bestOfByRound[1] ?? cfg.seriesDefault);

  for (let i = 0; i < size; i += 2) {
    matches.push({
      id: id('WB', 1, i / 2 + 1),
      round: 1,
      bo: bo1,
      a: slots[i] ? { teamId: slots[i]!.id } : { teamId: 'BYE' },
      b: slots[i + 1] ? { teamId: slots[i + 1]!.id } : { teamId: 'BYE' },
    });
  }

  // later rounds
  let prev = matches.filter((m) => m.round === 1).map((m) => m.id);

  for (let r = 2; r <= rounds; r++) {
    const bor = toBo(cfg.bestOfByRound[r] ?? cfg.seriesDefault);
    const curr: string[] = [];

    for (let i = 0; i < prev.length; i += 2) {
      const m: Match = {
        id: id('WB', r, i / 2 + 1),
        round: r,
        bo: bor,
        a: { from: 'match', matchId: prev[i], winner: true },
        b: { from: 'match', matchId: prev[i + 1], winner: true },
      };
      matches.push(m);
      curr.push(m.id);
    }
    prev = curr;
  }

  return { matches, rounds };
}
