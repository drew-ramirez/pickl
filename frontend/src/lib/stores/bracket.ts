import { writable, derived, get } from 'svelte/store';
import type {
	BracketState,
	ConfigState,
	FormatId,
	Match,
	SeriesId,
	Team
} from '$lib/types/bracket';
import { generateSingle } from '$lib/utils/bracket-engine/single';
import { generateDouble } from '$lib/utils/bracket-engine/double';
import { initSwiss, pairSwiss, reportSwiss } from '$lib/utils/bracket-engine/swiss';
import { teamsIndex, resolveSlot, toBo } from '$lib/utils/bracket-engine/utils';

const SAMPLE_TEAMS: Team[] = Array.from({ length: 8 }).map((_, i) => ({
	id: `t${i + 1}`,
	name: `TEAM ${String.fromCharCode(65 + i)}`,
	seed: i + 1
}));

export const config = writable<ConfigState>({
	seriesDefault: 'bo3',
	bestOfByRound: { 1: 'bo1', 2: 'bo3' },
	thirdPlaceMatch: false
});

export const bracket = writable<BracketState>({
	format: 'single',
	teams: SAMPLE_TEAMS,
	matches: [],
	rounds: 0
});

function build(format: FormatId) {
	const b = get(bracket);
	const c = get(config);
	const teams = b.teams;

	if (format === 'single') {
		const { matches, rounds } = generateSingle(teams, c);
		bracket.set({ format, teams, matches, rounds });
	} else if (format === 'double') {
		const { matches, rounds } = generateDouble(teams, c);
		bracket.set({ format, teams, matches, rounds });
	} else {
		const swiss = pairSwiss(initSwiss(teams, 5, c), c);
		bracket.set({ format, teams, matches: swiss.pairings, rounds: 0, swiss });
	}
}

build('single');

export const columns = derived(bracket, ($b) => {
	const map = new Map<string, Match[]>();
	const key = (lane: string | undefined, round: number) => `${lane ?? 'wb'}:${round}`;

	for (const m of $b.matches) {
		const k = key(m.lane, m.round);

		if (!map.has(k)) map.set(k, []);
		map.get(k)!.push(m);
	}

	const lanes: (string | undefined)[] = ['upper', 'lower', 'finals', undefined];

	const out: { title: string; lane: string | undefined; round: number; matches: Match[] }[] = [];

	for (const lane of lanes) {
		const rounds = Array.from(map.keys())
			.filter((k) => k.startsWith(`${lane ?? 'wb'}:`))
			.map((k) => +k.split(':')[1])
			.sort((a, b) => a - b);

		for (const r of rounds) {
			const mm = map.get(`${lane ?? 'wb'}:${r}`)!;

			if (mm.length)
				out.push({
					title: lane ? `${lane} • Round ${r}` : `Round ${r}`,
					lane,
					round: r,
					matches: mm
				});
		}
	}
	return out;
});

export function setFormat(f: FormatId) {
	build(f);
}

export function setTeamCount(n: number) {
	const b = get(bracket);
	const teams = Array.from({ length: n }).map(
		(_, i) =>
			b.teams[i] ?? { id: `t${i + 1}`, name: `TEAM ${String.fromCharCode(65 + i)}`, seed: i + 1 }
	);
	bracket.update((v) => ({ ...v, teams }));
	build(get(bracket).format);
}

export function shuffleTeams() {
	const b = get(bracket);
	const a = [...b.teams];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	bracket.set({ ...b, teams: a });
	build(b.format);
}

export function setSeriesForRound(round: number, series: SeriesId) {
	config.update((c) => ({ ...c, bestOfByRound: { ...c.bestOfByRound, [round]: series } }));
	build(get(bracket).format);
}

export function updateResult(matchId: string, aScore: number, bScore: number) {
	bracket.update((b) => {
		const m = b.matches.find((x) => x.id === matchId);
		if (!m) return b;
		const needed = m.bo; // already numeric
		const winner =
			aScore > bScore
				? 'a'
				: bScore > aScore
					? 'b'
					: aScore === needed
						? 'a'
						: bScore === needed
							? 'b'
							: 'a';
		m.result = { a: aScore, b: bScore, winner } as any;

		if (b.format === 'swiss' && b.swiss) {
			const idx = b.swiss.pairings.findIndex((x) => x.id === matchId);
			if (idx !== -1) {
				reportSwiss(b.swiss, m);
				const allDone = b.swiss.pairings.every((x) => x.result);
				if (allDone && b.swiss.round < b.swiss.maxRounds) {
					b.swiss.round += 1;
					const next = pairSwiss(b.swiss, get(config));
					b.swiss = next;
					b.matches = next.pairings;
				}
			}
		}
		return b;
	});
}

export const resolved = derived(bracket, ($b) => {
	const idx = teamsIndex($b.teams);
	const mi = new Map($b.matches.map((m) => [m.id, m]));

	const nameOf = (slot: any) =>
		'teamId' in slot ? (idx.get(slot.teamId) ?? slot.teamId) : resolveSlot(slot, mi, idx);
	return { nameOf };
});
