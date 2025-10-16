import { id, roundsFor, seedTeams, toBo, nextPow2 } from './utils';
import type { Match, Team } from '$lib/types/bracket';
import type { ConfigState } from '$lib/types/bracket';

export function generateDouble(
	teams: Team[],
	cfg: ConfigState
): { matches: Match[]; rounds: number } {
	const slots = seedTeams(teams);
	const size = nextPow2(teams.length);
	const rounds = roundsFor(size);

	const matches: Match[] = [];
	const wbByRound: string[][] = [];

	// WB R1
	const bo1 = toBo(cfg.bestOfByRound[1] ?? cfg.seriesDefault);
	const wb1: string[] = [];
	for (let i = 0; i < size; i += 2) {
		const idd = id('WB', 1, i / 2 + 1);
		matches.push({
			id: idd,
			round: 1,
			lane: 'upper',
			bo: bo1,
			a: slots[i] ? { teamId: slots[i]!.id } : { teamId: 'BYE' },
			b: slots[i + 1] ? { teamId: slots[i + 1]!.id } : { teamId: 'BYE' }
		});
		wb1.push(idd);
	}
	wbByRound.push(wb1);

	// WB later rounds
	for (let r = 2; r <= rounds; r++) {
		const prev = wbByRound[r - 2];
		const list: string[] = [];
		const bor = toBo(cfg.bestOfByRound[r] ?? cfg.seriesDefault);
		for (let i = 0; i < prev.length; i += 2) {
			const idd = id('WB', r, i / 2 + 1);
			matches.push({
				id: idd,
				round: r,
				lane: 'upper',
				bo: bor,
				a: { from: 'match', matchId: prev[i], winner: true },
				b: { from: 'match', matchId: prev[i + 1], winner: true }
			});
			list.push(idd);
		}
		wbByRound.push(list);
	}

	// Lower Bracket rounds mapping good for 4/8/16
	const lbRounds = 2 * (rounds - 1);
	const lbByRound: string[][] = [];

	// LB R1: Winners Bracket R1 losers
	const lb1: string[] = [];
	for (let i = 0; i < wbByRound[0].length; i += 2) {
		const idd = id('LB', 1, i / 2 + 1);
		matches.push({
			id: idd,
			round: 1,
			lane: 'lower',
			bo: bo1,
			a: { from: 'match', matchId: wbByRound[0][i], winner: false },
			b: { from: 'match', matchId: wbByRound[0][i + 1], winner: false }
		});
		lb1.push(idd);
	}
	lbByRound.push(lb1);

	for (let r = 2; r <= lbRounds; r++) {
		const prev = lbByRound[r - 2];
		const list: string[] = [];
		const bor = toBo(cfg.seriesDefault);
		const inject = r % 2 === 1; // odd LB rounds get WB losers
		const wbRound = Math.ceil(r / 2); // 3 to 2, 5 to 3, so on

		for (let i = 0; i < prev.length; i += 2) {
			const left = prev[i],
				right = prev[i + 1];
			const idd = id('LB', r, i / 2 + 1);
			matches.push({
				id: idd,
				round: r,
				lane: 'lower',
				bo: bor,
				a: { from: 'match', matchId: left, winner: true },
				b: inject
					? {
							from: 'match',
							matchId: (wbByRound[wbRound - 1] ?? [prev[i]])[
								(i / 2) % (wbByRound[wbRound - 1]?.length ?? 1)
							],
							winner: false
						}
					: { from: 'match', matchId: right, winner: true }
			});
			list.push(idd);
		}
		lbByRound.push(list);
	}

	// final match
	const gfId = id('GF', 1, 1);
	const gfBo = toBo(cfg.bestOfByRound[rounds] ?? cfg.seriesDefault);
	matches.push({
		id: gfId,
		round: 1,
		lane: 'finals',
		bo: gfBo,
		a: { from: 'match', matchId: wbByRound[rounds - 1][0], winner: true },
		b: { from: 'match', matchId: lbByRound[lbRounds - 1][0], winner: true }
	});

	return { matches, rounds };
}
