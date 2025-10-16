import type { Match, SwissState, RecordKey } from '$lib/types/bracket';

export function swissOrderForRound(r: number): RecordKey[] {
	switch (r) {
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

export function labelForBucket(b: RecordKey): string {
	if (b === '2-0' || b === '2-1' || b === '2-2') return `${b} • ADVANCES`;
	if (b === '0-2' || b === '1-2') return `${b} • ELIMINATED`;
	return b;
}

// --- internal helpers ---
function choose(n: number, k: number): number {
	if (k < 0 || k > n) return 0;
	if (k === 0 || k === n) return 1;
	// n is tiny here (<=4)
	let num = 1,
		den = 1;
	for (let i = 1; i <= k; i++) {
		num *= n - (k - i);
		den *= i;
	}
	return Math.round(num / den);
}

function expectedTeamsInBucket(N: number, bucket: RecordKey): number {
	const [wStr, lStr] = bucket.split('-');
	const w = Number(wStr),
		l = Number(lStr);
	const rMinus1 = w + l;
	const t = (N * choose(rMinus1, w)) / Math.max(1, 1 << rMinus1);
	// round to even so we can pair
	return Math.max(0, 2 * Math.round(t / 2));
}

function bucketMatchCount(N: number, bucket: RecordKey): number {
	return Math.max(1, expectedTeamsInBucket(N, bucket) / 2);
}

function tbdMatch(key: number, bo: 1 | 3 | 5): Match {
	return { id: `SW:${key}`, round: 0, bo, a: { teamId: 'TBD' }, b: { teamId: 'TBD' } };
}

// --- main builder ---
// Returns: columns (left to right), where each column has "groups" (buckets stacked to bottom)
export function buildSwissColumns(
	teamsCount: number,
	swiss: SwissState | undefined,
	maxRoundsFallback = 5
): Array<{ groups: Array<{ title: string; matches: Match[] }> }> {
	if (!swiss) return [];

	const curRound = swiss.round;
	const maxRounds = swiss.maxRounds ?? maxRoundsFallback;
	const actual = swiss.pairings as Match[];

	const cols: Array<{ groups: Array<{ title: string; matches: Match[] }> }> = [];

	for (let r = 1; r <= maxRounds; r++) {
		const buckets = swissOrderForRound(r);
		const groups: Array<{ title: string; matches: Match[] }> = [];

		for (const b of buckets) {
			const title = labelForBucket(b);
			const bo: 1 | 3 | 5 = r <= 2 ? 1 : 3; // Bo1 for R1–R2, Bo3 for R3+

			if (r === curRound) {
				const ms = actual.filter((m) => m.bucket === b);
				groups.push({
					title,
					matches: ms.length ? ms : [tbdMatch(r * 100 + groups.length + 1, bo)]
				});
			} else {
				const count = bucketMatchCount(teamsCount, b);
				const ms = Array.from({ length: count }, (_, i) => tbdMatch(r * 100 + i + 1, bo));
				groups.push({ title, matches: ms });
			}
		}

		cols.push({ groups });
	}

	return cols;
}
