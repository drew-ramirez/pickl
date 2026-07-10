import { writable, derived, get } from 'svelte/store';
import type {
  BracketState,
  ConfigState,
  FormatId,
  Match,
  SeriesId,
  Team,
  SlotRef,
  SwissState,
} from '$lib/types/bracket';
import { generateSingle } from '$lib/utils/bracket-engine/single';
import { generateDouble } from '$lib/utils/bracket-engine/double';
import {
  initSwiss,
  pairSwiss,
  reportSwiss,
} from '$lib/utils/bracket-engine/swiss';
import {
  teamsIndex,
  resolveSlot,
  toBo,
  slotOf,
} from '$lib/utils/bracket-engine/utils';
import { isFirstRoundMatch } from '$lib/utils/bracket-engine/first-round';

const SAMPLE_TEAMS: Team[] = Array.from({ length: 8 }).map((_, i) => ({
  id: `t${i + 1}`,
  name: `TEAM ${String.fromCharCode(65 + i)}`,
  seed: i + 1,
}));

const createDefaultTeams = () => SAMPLE_TEAMS.map((team) => ({ ...team }));
const createDefaultConfig = (seriesDefault: SeriesId = 'bo3'): ConfigState => ({
  seriesDefault,
  bestOfByRound: { 1: seriesDefault },
  thirdPlaceMatch: false,
});
const createDefaultBracket = (): BracketState => ({
  format: 'single',
  teams: createDefaultTeams(),
  matches: [],
  rounds: 0,
});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const configCache = new Map<string, ConfigState>();
const bracketCache = new Map<string, BracketState>();
type FirstRoundOverride = { a: string; b: string };
const firstRoundOverridesCache = new Map<
  string,
  Map<string, FirstRoundOverride>
>();
let firstRoundOverrides = new Map<string, FirstRoundOverride>();

function persistOverrides() {
  firstRoundOverridesCache.set(
    get(collectionId),
    cloneOverrides(firstRoundOverrides),
  );
}
function cloneOverrides(
  source: Map<string, FirstRoundOverride>,
): Map<string, FirstRoundOverride> {
  return new Map(
    Array.from(source.entries(), ([matchId, value]) => [matchId, { ...value }]),
  );
}

function applyFirstRoundOverrides(matches: Match[]): Match[] {
  if (!firstRoundOverrides.size) return matches;
  return matches.map((match) => {
    if (!isFirstRoundMatch(match)) return match;
    const override = firstRoundOverrides.get(match.id);
    if (!override) return match;
    return {
      ...match,
      a: slotOf(override.a),
      b: slotOf(override.b),
    };
  });
}

type MatchScore = { a: number; b: number };
const savedResults = new Map<string, MatchScore>();
const pendingResults = new Map<string, MatchScore>();
const resultsDirty = writable(false);
const roundRulesDirty = writable(false);

function clearResultsState() {
  savedResults.clear();
  pendingResults.clear();
  resultsDirty.set(false);
}

function setPendingResult(matchId: string, aScore: number, bScore: number) {
  pendingResults.set(matchId, { a: aScore, b: bScore });
}

function cloneScore(src: MatchScore | undefined): MatchScore | undefined {
  return src ? { a: src.a, b: src.b } : undefined;
}

function cloneMatchResult(src: Match['result']): Match['result'] {
  return src ? { ...src } : undefined;
}

function cloneSwissState(state: SwissState): SwissState {
  return {
    ...state,
    pairings: state.pairings.map((match) => ({
      ...match,
      result: cloneMatchResult(match.result),
    })),
    standings: state.standings.map((row) => ({ ...row })),
    history: Object.fromEntries(
      Object.entries(state.history).map(([teamId, opponents]) => [
        teamId,
        new Set(opponents),
      ]),
    ),
    advanced: state.advanced ? [...state.advanced] : undefined,
    eliminated: state.eliminated ? [...state.eliminated] : undefined,
  };
}

function syncResultsDirty() {
  let dirty = false;
  if (pendingResults.size !== savedResults.size) {
    dirty = true;
  } else {
    for (const [matchId, pending] of pendingResults) {
      const saved = savedResults.get(matchId);
      if (!saved || saved.a !== pending.a || saved.b !== pending.b) {
        dirty = true;
        break;
      }
    }
    if (!dirty) {
      for (const matchId of savedResults.keys()) {
        if (!pendingResults.has(matchId)) {
          dirty = true;
          break;
        }
      }
    }
  }
  resultsDirty.set(dirty);
}

export const collectionId = writable('default');

export function setCollectionId(value: string | null | undefined) {
  const normalized = (value ?? 'default').trim() || 'default';
  const current = get(collectionId);
  if (current === normalized) return;

  configCache.set(current, clone(get(config)));
  bracketCache.set(current, clone(get(bracket)));
  firstRoundOverridesCache.set(current, cloneOverrides(firstRoundOverrides));

  collectionId.set(normalized);
  clearResultsState();

  const cachedConfig = configCache.get(normalized);
  if (cachedConfig) {
    config.set(clone(cachedConfig));
  } else {
    config.set(createDefaultConfig());
  }

  const cachedBracket = bracketCache.get(normalized);
  if (cachedBracket) {
    bracket.set(clone(cachedBracket));
  } else {
    bracket.set(createDefaultBracket());
    build('single');
  }

  const cachedOverrides = firstRoundOverridesCache.get(normalized);
  firstRoundOverrides = cachedOverrides
    ? cloneOverrides(cachedOverrides)
    : new Map();
}

export const config = writable<ConfigState>(createDefaultConfig());

export const bracket = writable<BracketState>(createDefaultBracket());

function determineWinner(
  bo: 1 | 3 | 5,
  aScore: number,
  bScore: number,
): 'a' | 'b' | null {
  const requiredWins = Math.floor(bo / 2) + 1;
  if (aScore >= requiredWins && aScore > bScore) return 'a';
  if (bScore >= requiredWins && bScore > aScore) return 'b';
  return null;
}

function applyResultToBracket(
  matchId: string,
  aScore: number,
  bScore: number,
): boolean {
  let applied = false;
  bracket.update((b) => {
    const matchIndex = b.matches.findIndex((x) => x.id === matchId);
    if (matchIndex === -1) return b;
    applied = true;
    const target = b.matches[matchIndex];
    const winner = determineWinner(target.bo, aScore, bScore);
    const updatedMatch: Match = {
      ...target,
      result: { a: aScore, b: bScore, winner },
    };
    const matches = b.matches.slice();
    matches[matchIndex] = updatedMatch;

    let swissState = b.swiss;
    if (b.format === 'swiss' && b.swiss) {
      const idx = b.swiss.pairings.findIndex((x) => x.id === matchId);
      if (idx !== -1) {
        const nextSwiss = cloneSwissState(b.swiss);
        nextSwiss.pairings[idx] = updatedMatch;
        swissState = reportSwiss(nextSwiss, updatedMatch);
        const allDone = swissState.pairings.every((x) => x.result);
        if (allDone && swissState.round < swissState.maxRounds) {
          swissState = { ...swissState, round: swissState.round + 1 };
          const next = pairSwiss(swissState, get(config));
          swissState = next;
          return { ...b, matches: next.pairings, swiss: next };
        }
        return { ...b, matches, swiss: swissState };
      }
    }
    return { ...b, matches, swiss: swissState };
  });
  return applied;
}

function build(format: FormatId) {
  const b = get(bracket);
  const c = get(config);
  const teams = b.teams;
  const previousResults = new Map(
    b.matches.map((match) => [match.id, match.result]),
  );

  let matches: Match[] = [];
  let rounds = 0;
  let swissState: BracketState['swiss'] | undefined;

  if (format === 'single') {
    const generated = generateSingle(teams, c);
    matches = generated.matches;
    rounds = generated.rounds;
  } else if (format === 'double') {
    const generated = generateDouble(teams, c);
    matches = generated.matches;
    rounds = generated.rounds;
  } else {
    const swiss = pairSwiss(initSwiss(teams, 5, c), c);
    matches = swiss.pairings;
    rounds = 0;
    swissState = swiss;
  }

  matches = applyFirstRoundOverrides(matches).map((match) => {
    const previous = previousResults.get(match.id);
    if (!previous) return match;
    const aScore = typeof previous.a === 'number' ? previous.a : 0;
    const bScore = typeof previous.b === 'number' ? previous.b : 0;
    const winner = determineWinner(match.bo, aScore, bScore);
    return {
      ...match,
      result:
        previous.a !== undefined || previous.b !== undefined || previous.winner
          ? { a: aScore, b: bScore, winner }
          : match.result,
    };
  });

  bracket.set({
    format,
    teams,
    matches,
    rounds,
    swiss: swissState,
  });
}

build('single');

export const hasUnsavedResults = derived(resultsDirty, ($dirty) => $dirty);

export const columns = derived(bracket, ($b) => {
  const map = new Map<string, Match[]>();
  const key = (lane: string | undefined, round: number) =>
    `${lane ?? 'wb'}:${round}`;

  for (const m of $b.matches) {
    const k = key(m.lane, m.round);

    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(m);
  }

  const lanes: (string | undefined)[] = ['upper', 'lower', 'finals', undefined];

  const out: {
    title: string;
    lane: string | undefined;
    round: number;
    matches: Match[];
  }[] = [];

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
          matches: mm,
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
      b.teams[i] ?? {
        id: `t${i + 1}`,
        name: `TEAM ${String.fromCharCode(65 + i)}`,
        seed: i + 1,
      },
  );
  bracket.update((v) => ({ ...v, teams }));
  firstRoundOverrides = new Map();
  persistOverrides();
  build(get(bracket).format);
}

export function setSimulatorTeamNames(names: string[]) {
  const current = get(bracket);
  const cap = current.format === 'double' ? 8 : 16;
  const count = Math.max(
    4,
    Math.min(cap, names.length || current.teams.length || 8),
  );
  const teams = Array.from({ length: count }).map((_, index) => {
    const existing = current.teams[index];
    const name = names[index]?.trim() || existing?.name || `Team ${index + 1}`;
    return {
      id: existing?.id ?? `t${index + 1}`,
      name,
      seed: index + 1,
      logoUrl: existing?.logoUrl,
    };
  });
  bracket.update((value) => ({ ...value, teams }));
  firstRoundOverrides = new Map();
  persistOverrides();
  build(current.format);
}

export function shuffleTeams() {
  const b = get(bracket);
  const a = [...b.teams];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  bracket.set({ ...b, teams: a });
  firstRoundOverrides = new Map();
  persistOverrides();
  build(b.format);
}

export function setSeriesForRound(round: number, series: SeriesId) {
  config.update((c) => ({
    ...c,
    bestOfByRound: { ...c.bestOfByRound, [round]: series },
  }));
  build(get(bracket).format);
  roundRulesDirty.set(true);
}

export function updateResult(
  matchId: string,
  aScore: number,
  bScore: number,
  options?: { trackDirty?: boolean },
) {
  const applied = applyResultToBracket(matchId, aScore, bScore);
  if (!applied) return;
  if (options?.trackDirty === false) return;
  setPendingResult(matchId, aScore, bScore);
  syncResultsDirty();
}

type SlotStatus = 'seed' | 'winner' | 'loser' | 'tbd' | 'bye';

export const resolved = derived(bracket, ($b) => {
  const idx = teamsIndex($b.teams);
  const mi = new Map($b.matches.map((m) => [m.id, m]));

  const slotName = (slot: SlotRef): string =>
    'teamId' in slot
      ? (idx.get(slot.teamId) ?? slot.teamId)
      : resolveSlot(slot, mi, idx);

  const slotStatus = (slot: SlotRef): SlotStatus => {
    if ('teamId' in slot) {
      if (slot.teamId === 'BYE') return 'bye';
      if (slot.teamId === 'TBD') return 'tbd';
      return 'seed';
    }
    const match = mi.get(slot.matchId);
    if (!match || !match.result || !match.result.winner) return 'tbd';
    return slot.winner ? 'winner' : 'loser';
  };

  const slotInfo = (slot: SlotRef) => ({
    name: slotName(slot),
    status: slotStatus(slot),
  });

  return {
    nameOf: slotName,
    slotInfo,
  };
});

function withSeeds(teams: Team[]): Team[] {
  return teams.map((team, index) => ({
    id: team.id ?? `team-${index + 1}`,
    name: team.name ?? `Team ${index + 1}`,
    seed: team.seed ?? index + 1,
    logoUrl: team.logoUrl,
  }));
}

export function loadBracketPreset(options: {
  teams: Team[];
  format: FormatId;
  seriesDefault?: SeriesId;
  bestOfByRound?: Record<number, SeriesId>;
}) {
  const sanitizedTeams = withSeeds(options.teams);
  const cfg = createDefaultConfig(options.seriesDefault ?? 'bo3');
  if (options.bestOfByRound) {
    cfg.bestOfByRound = { ...cfg.bestOfByRound, ...options.bestOfByRound };
  }

  clearResultsState();
  roundRulesDirty.set(false);
  config.set(cfg);
  bracket.set({
    format: options.format,
    teams: sanitizedTeams,
    matches: [],
    rounds: 0,
  });
  firstRoundOverrides = new Map();
  persistOverrides();

  build(options.format);
}

export function loadSavedResults(
  matches: Array<{ matchId: string; a: number; b: number }>,
) {
  const existing = get(bracket).matches;
  for (const match of existing) {
    const currentA = match.result?.a ?? 0;
    const currentB = match.result?.b ?? 0;
    if (currentA > 0 || currentB > 0) {
      applyResultToBracket(match.id, 0, 0);
    }
  }
  clearResultsState();
  for (const entry of matches ?? []) {
    if (!entry || typeof entry.matchId !== 'string') continue;
    const matchId = entry.matchId;
    const aScore = Math.max(0, Math.floor(entry.a ?? 0));
    const bScore = Math.max(0, Math.floor(entry.b ?? 0));
    if (aScore <= 0 && bScore <= 0) continue;
    savedResults.set(matchId, { a: aScore, b: bScore });
    pendingResults.set(matchId, { a: aScore, b: bScore });
    applyResultToBracket(matchId, aScore, bScore);
  }
  syncResultsDirty();
}

export function getPendingResultsSnapshot(): Array<{
  matchId: string;
  a: number;
  b: number;
  teamAName?: string;
  teamBName?: string;
}> {
  const state = get(bracket);
  const idx = teamsIndex(state.teams);
  const matchesById = new Map(state.matches.map((m) => [m.id, m]));

  const slotName = (slot: SlotRef): string =>
    'teamId' in slot
      ? (idx.get(slot.teamId) ?? slot.teamId)
      : resolveSlot(slot, matchesById, idx);

  return Array.from(pendingResults.entries()).map(([matchId, score]) => {
    const match = matchesById.get(matchId);
    const teamAName = match ? slotName(match.a) : undefined;
    const teamBName = match ? slotName(match.b) : undefined;
    return {
      matchId,
      a: score.a,
      b: score.b,
      ...(teamAName ? { teamAName } : {}),
      ...(teamBName ? { teamBName } : {}),
    };
  });
}

export function markResultsSaved() {
  savedResults.clear();
  for (const [matchId, score] of pendingResults.entries()) {
    savedResults.set(matchId, { ...score });
  }
  syncResultsDirty();
}

export function markRoundRulesSaved() {
  roundRulesDirty.set(false);
}

export const hasUnsavedRoundRules = derived(roundRulesDirty, ($d) => $d);

export function getFirstRoundMatchups(): Array<{
  matchId: string;
  label: string;
  a: string;
  b: string;
}> {
  const state = get(bracket);
  let index = 1;
  return state.matches
    .filter((match) => isFirstRoundMatch(match))
    .map((match) => {
      const label = `Match ${index++}`;
      const a = 'teamId' in match.a ? match.a.teamId : 'BYE';
      const b = 'teamId' in match.b ? match.b.teamId : 'BYE';
      return { matchId: match.id, label, a, b };
    });
}

export function setFirstRoundMatchups(
  matchups: Array<{ matchId: string; a: string; b: string }>,
) {
  const lookup = new Map(matchups.map((entry) => [entry.matchId, entry]));
  firstRoundOverrides = new Map(
    matchups.map((entry) => [
      entry.matchId,
      {
        a: entry.a && entry.a.length ? entry.a : 'BYE',
        b: entry.b && entry.b.length ? entry.b : 'BYE',
      },
    ]),
  );
  persistOverrides();

  bracket.update((current) => {
    if (!lookup.size) return current;

    const matches = current.matches.map((match) => {
      if (!isFirstRoundMatch(match)) return match;
      const entry = lookup.get(match.id);
      if (!entry) return match;

      return {
        ...match,
        a: { teamId: entry.a ?? 'BYE' },
        b: { teamId: entry.b ?? 'BYE' },
      };
    });

    return { ...current, matches };
  });
}
