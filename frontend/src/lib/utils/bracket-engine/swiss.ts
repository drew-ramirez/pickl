import { id, toBo } from './utils';
import type { Match, Team, ConfigState, SwissState } from '$lib/types/bracket';

export function initSwiss(teams: Team[], rounds: number, cfg: ConfigState): SwissState {
	return {
		round: 1,
		maxRounds: rounds,
		pairings: [],
		standings: teams.map((t) => ({ teamId: t.id, wins: 0, losses: 0, omw: 0 })),
		history: Object.fromEntries(teams.map((t) => [t.id, new Set<string>()]))
	};
}

const byRecord = (a: any, b: any) => b.wins - a.wins || b.omw - a.omw;

export function pairSwiss(state: SwissState, cfg: ConfigState): SwissState {
	const bo = toBo(cfg.seriesDefault);
	const pool = [...state.standings].sort(byRecord);
	const used = new Set<string>();
	const pairs: Match[] = [];

	// group by win loss
	const buckets = new Map<string, any[]>();
	for (const s of pool) {
		const key = `${s.wins}-${s.losses}`;
		if (!buckets.has(key)) buckets.set(key, []);
		buckets.get(key)!.push(s);
	}

	for (const [, list] of buckets) {

		for (let i = 0; i < list.length; i++) {

			const a = list[i];

			if (used.has(a.teamId)) continue;

			let opp = -1;

			for (let j = i + 1; j < list.length; j++) {

				const b = list[j];

				if (!used.has(b.teamId) && !state.history[a.teamId].has(b.teamId)) {
					opp = j;
					break;
				}
			}
			
            if (opp === -1) {

				// BYE or cross-bucket, fallback
				const nb = pool.find(
					(b) =>
						!used.has(b.teamId) && b.teamId !== a.teamId && !state.history[a.teamId].has(b.teamId)
				);
				
                if (!nb) {

					used.add(a.teamId);
					pairs.push({
						id: id('SW', state.round, pairs.length + 1),
						round: state.round,
						bo,
						a: { teamId: a.teamId },
						b: { teamId: 'BYE' }

					});

				} else {

					used.add(a.teamId);
					used.add(nb.teamId);
					pairs.push({
						id: id('SW', state.round, pairs.length + 1),
						round: state.round,
						bo,
						a: { teamId: a.teamId },
						b: { teamId: nb.teamId }
                        
					});

				}

			} else {

				const b = list[opp];
				used.add(a.teamId);
				used.add(b.teamId);
				pairs.push({
					id: id('SW', state.round, pairs.length + 1),
					round: state.round,
					bo,
					a: { teamId: a.teamId },
					b: { teamId: b.teamId }

				});
			}
		}
	}

	return { ...state, pairings: pairs };
}

export function reportSwiss(state: SwissState, match: Match): SwissState {

	if (!match.result) return state;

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

		state.history[aId].add(bId);
		state.history[bId].add(aId);
		aWin ? (inc(aId, { w: 1 }), inc(bId, { l: 1 })) : (inc(bId, { w: 1 }), inc(aId, { l: 1 }));

	} 
    else if (aId !== 'BYE') inc(aId, { w: 1 });
	else if (bId !== 'BYE') inc(bId, { w: 1 });

	for (const row of state.standings) 
        row.omw = row.wins / Math.max(1, row.wins + row.losses);
    
	return state;
}
