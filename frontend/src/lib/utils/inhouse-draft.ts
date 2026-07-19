import type { Player, Role } from '../types/player';
import {
  extractLobbyParticipantNames,
  sanitizeLobbyParticipantName,
} from '../domain/inhouse-lobby';
import { coreRoles, createEmptyTeam, type Team } from './teams';

export type DraftMode = 'tournament' | 'inhouse';
export type InhouseParticipantCount = 6 | 8 | 10;

export type RankBucket =
  | 'Unranked'
  | 'Bronze'
  | 'Silver'
  | 'Silver-Gold'
  | 'Gold'
  | 'Gold-Platinum'
  | 'Platinum'
  | 'Platinum-Emerald'
  | 'Emerald'
  | 'Emerald-Diamond'
  | 'Diamond'
  | 'Diamond-Master'
  | 'Master'
  | 'Grandmaster'
  | 'Challenger';

export type DraftLobbyPlayer = Player & {
  lobbyId: string;
  displayName: string;
  source: 'known' | 'verified' | 'lobby';
  rankBucket: RankBucket;
  draftPoints: number;
  matchedRiotId?: string | null;
};

export type DraftLobbyState = {
  players: DraftLobbyPlayer[];
  rankPoints: Record<RankBucket, number>;
  opggRegion: string;
  participantCount: InhouseParticipantCount;
};

export type InhouseBalanceResult = {
  ok: boolean;
  teams: Team[];
  totals: [number, number];
  pointGap: number;
  warnings: string[];
  variationIndex?: number;
  variationCount?: number;
};

export type InhouseBalanceOptions = {
  variation?: number;
  pointGapTolerance?: number;
  participantCount?: InhouseParticipantCount;
};

export const inhouseParticipantCounts = [6, 8, 10] as const;

export function sanitizeInhouseParticipantCount(
  value: unknown,
): InhouseParticipantCount {
  const count = typeof value === 'number' ? value : Number(value);
  return inhouseParticipantCounts.includes(count as InhouseParticipantCount)
    ? (count as InhouseParticipantCount)
    : 10;
}

export const rankBucketOptions: Array<{
  value: RankBucket;
  label: string;
  shortLabel: string;
  defaultPoints: number;
}> = [
  { value: 'Unranked', label: 'Unranked', shortLabel: 'U', defaultPoints: 0 },
  { value: 'Bronze', label: 'Bronze', shortLabel: 'B', defaultPoints: 1 },
  { value: 'Silver', label: 'Silver', shortLabel: 'S', defaultPoints: 3 },
  {
    value: 'Silver-Gold',
    label: 'Silver/Gold',
    shortLabel: 'SG',
    defaultPoints: 4,
  },
  { value: 'Gold', label: 'Gold', shortLabel: 'G', defaultPoints: 5 },
  {
    value: 'Gold-Platinum',
    label: 'Gold/Plat',
    shortLabel: 'GP',
    defaultPoints: 6,
  },
  { value: 'Platinum', label: 'Platinum', shortLabel: 'P', defaultPoints: 7 },
  {
    value: 'Platinum-Emerald',
    label: 'Plat/Emerald',
    shortLabel: 'PE',
    defaultPoints: 8,
  },
  { value: 'Emerald', label: 'Emerald', shortLabel: 'E', defaultPoints: 9 },
  {
    value: 'Emerald-Diamond',
    label: 'Emerald/Diamond',
    shortLabel: 'ED',
    defaultPoints: 10,
  },
  { value: 'Diamond', label: 'Diamond', shortLabel: 'D', defaultPoints: 11 },
  {
    value: 'Diamond-Master',
    label: 'Diamond/Master',
    shortLabel: 'DM',
    defaultPoints: 12,
  },
  { value: 'Master', label: 'Master', shortLabel: 'M', defaultPoints: 13 },
  {
    value: 'Grandmaster',
    label: 'Grandmaster',
    shortLabel: 'GM',
    defaultPoints: 15,
  },
  {
    value: 'Challenger',
    label: 'Challenger',
    shortLabel: 'C',
    defaultPoints: 17,
  },
];

export const rankBucketValues = rankBucketOptions.map((option) => option.value);

export const defaultRankPoints = Object.fromEntries(
  rankBucketOptions.map((option) => [option.value, option.defaultPoints]),
) as Record<RankBucket, number>;

export function normalizeLobbyRoles(
  values: unknown,
  fallback: Array<Role | null | undefined> = [],
) {
  const candidates = Array.isArray(values) ? values : fallback;
  const roles: Role[] = [];

  for (const value of candidates) {
    if (!coreRoles.includes(value as Role)) continue;
    const role = value as Role;
    if (!roles.includes(role)) roles.push(role);
  }

  return roles;
}

export function lobbyPlayerRoles(
  player: Pick<Player, 'primaryRole' | 'secondaryRole'> & { roles?: unknown },
): Role[] {
  return normalizeLobbyRoles(player.roles, [
    player.primaryRole,
    player.secondaryRole,
  ]);
}

export function withLobbyRoles<T extends Player>(player: T, roles: Role[]): T {
  const normalized = normalizeLobbyRoles(roles);
  return {
    ...player,
    roles: normalized,
    primaryRole: normalized[0] ?? 'N/A',
    secondaryRole: normalized[1] ?? 'N/A',
  };
}

export const opggRegionOptions = [
  { value: 'na', label: 'NA1' },
  { value: 'br', label: 'BR1' },
  { value: 'eune', label: 'EUN1' },
  { value: 'euw', label: 'EUW1' },
  { value: 'jp', label: 'JP1' },
  { value: 'kr', label: 'KR' },
  { value: 'lan', label: 'LA1' },
  { value: 'las', label: 'LA2' },
  { value: 'me', label: 'ME1' },
  { value: 'oce', label: 'OC1' },
  { value: 'ph', label: 'PH2' },
  { value: 'ru', label: 'RU' },
  { value: 'sg', label: 'SG2' },
  { value: 'th', label: 'TH2' },
  { value: 'tr', label: 'TR1' },
  { value: 'tw', label: 'TW2' },
  { value: 'vn', label: 'VN2' },
];

export function createPlaceholderLobbyPlayer(
  index: number,
  rankPoints: Record<RankBucket, number> = defaultRankPoints,
): DraftLobbyPlayer {
  const displayName = `Player ${index + 1}`;
  const rankBucket: RankBucket = 'Silver';
  return {
    timestamp: '',
    twitchUsername: displayName,
    riotId: displayName,
    peakRank: rankBucket,
    lastRank: rankBucket,
    primaryRole: 'N/A',
    secondaryRole: 'N/A',
    roles: [],
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: false,
    lobbyId: `placeholder-${index + 1}`,
    displayName,
    source: 'lobby',
    rankBucket,
    draftPoints: rankPoints[rankBucket] ?? defaultRankPoints[rankBucket],
    matchedRiotId: null,
  };
}

export function fillLobbyPlayers(
  players: DraftLobbyPlayer[],
  participantCount: InhouseParticipantCount,
  rankPoints: Record<RankBucket, number> = defaultRankPoints,
): DraftLobbyPlayer[] {
  return Array.from({ length: participantCount }, (_, index) => {
    return players[index] ?? createPlaceholderLobbyPlayer(index, rankPoints);
  });
}

export const defaultDraftLobbyState = (): DraftLobbyState => {
  const rankPoints = { ...defaultRankPoints };
  const participantCount = 10;
  return {
    players: fillLobbyPlayers([], participantCount, rankPoints),
    rankPoints,
    opggRegion: 'na',
    participantCount,
  };
};

export function sanitizeLobbyText(value: string): string {
  return sanitizeLobbyParticipantName(value);
}

export function normalizeRiotId(value: string): string {
  return sanitizeLobbyText(value).replace(/\s*#\s*/g, '#');
}

export function lobbyIdentityKey(value: string): string {
  return normalizeRiotId(value).toLowerCase();
}

export function splitRiotId(riotId: string): {
  name: string;
  tag: string | null;
} {
  const normalized = normalizeRiotId(riotId);
  const index = normalized.indexOf('#');
  if (index === -1) return { name: normalized, tag: null };
  return {
    name: sanitizeLobbyText(normalized.slice(0, index)),
    tag: sanitizeLobbyText(normalized.slice(index + 1)) || null,
  };
}

export function parseLobbyParticipantLine(line: string): string | null {
  const cleaned = sanitizeLobbyText(line)
    .replace(/\s+(?:has\s+)?joined\s+the\s+lobby\.?$/i, '')
    .replace(
      /\s*\uB2D8\uC774\s*\uB85C\uBE44\uC5D0\s*\uCC38\uAC00(?:\uD558\uC168|\uD588|\uD558\uC600)\uC2B5\uB2C8\uB2E4\.?$/u,
      '',
    )
    .trim();

  if (!cleaned || /^copy\s+and\s+paste/i.test(cleaned)) return null;
  return normalizeRiotId(cleaned);
}

function rankBucketFromText(value: string | null | undefined): RankBucket {
  const raw = sanitizeLobbyText(value ?? '').toLowerCase();
  if (
    !raw ||
    raw.includes('never') ||
    raw.includes('unranked') ||
    raw === 'n/a'
  ) {
    return 'Unranked';
  }
  if (raw.includes('challenger')) return 'Challenger';
  if (raw.includes('grandmaster') || raw === 'gm') return 'Grandmaster';
  if (raw.includes('master')) return 'Master';
  if (raw.includes('diamond')) return 'Diamond';
  if (raw.includes('emerald')) return 'Emerald';
  if (raw.includes('platinum') || raw.includes('plat')) return 'Platinum';
  if (raw.includes('gold')) return 'Gold';
  if (raw.includes('silver')) return 'Silver';
  if (raw.includes('bronze')) return 'Bronze';
  return 'Unranked';
}

export function rankBucketForPlayer(
  player: Player | null | undefined,
): RankBucket {
  if (!player) return 'Unranked';
  const peak = rankBucketFromText(player.peakRank);
  if (peak !== 'Unranked') return peak;
  return rankBucketFromText(player.lastRank);
}

function buildKnownIndexes(knownPlayers: Player[]) {
  const byRiotId = new Map<string, Player>();
  const byName = new Map<string, Player | null>();

  const addUniqueName = (name: string, player: Player) => {
    const key = sanitizeLobbyText(name).toLowerCase();
    if (!key) return;
    const current = byName.get(key);
    if (!current) {
      if (!byName.has(key)) byName.set(key, player);
      return;
    }
    if (lobbyIdentityKey(current.riotId) !== lobbyIdentityKey(player.riotId)) {
      byName.set(key, null);
    }
  };

  for (const player of knownPlayers) {
    if (player.riotId) {
      const riotId = normalizeRiotId(player.riotId);
      byRiotId.set(lobbyIdentityKey(riotId), player);
      const { name } = splitRiotId(riotId);
      if (name) addUniqueName(name, player);
    }
    if (player.twitchUsername) {
      addUniqueName(player.twitchUsername, player);
    }
  }

  return { byRiotId, byName };
}

function createLobbyPlayer(
  entry: string,
  knownPlayer: Player | null,
  rankPoints: Record<RankBucket, number>,
): DraftLobbyPlayer {
  const normalizedEntry = normalizeRiotId(entry);
  const displayName = normalizedEntry;
  const rankBucket = knownPlayer
    ? rankBucketForPlayer(knownPlayer)
    : 'Unranked';
  const draftPoints =
    rankPoints[rankBucket] ?? defaultRankPoints[rankBucket] ?? 0;
  const base: Player = knownPlayer
    ? { ...knownPlayer, riotId: normalizeRiotId(knownPlayer.riotId) }
    : {
        timestamp: '',
        twitchUsername: displayName,
        riotId: normalizedEntry,
        peakRank: rankBucket,
        lastRank: rankBucket,
        primaryRole: 'N/A',
        secondaryRole: 'N/A',
        roles: [],
        playerType: 'Primary Player',
        availableDuringSchedule: true,
        wantsCaptain: false,
      };

  const withRoles = withLobbyRoles(base, lobbyPlayerRoles(base));

  return {
    ...withRoles,
    lobbyId: lobbyIdentityKey(withRoles.riotId || displayName),
    displayName,
    source: knownPlayer ? 'known' : 'lobby',
    rankBucket,
    draftPoints,
    matchedRiotId: knownPlayer?.riotId
      ? normalizeRiotId(knownPlayer.riotId)
      : null,
  };
}

export function parseInhouseLobbyText(
  text: string,
  knownPlayers: Player[],
  rankPoints: Record<RankBucket, number> = defaultRankPoints,
): DraftLobbyPlayer[] {
  const indexes = buildKnownIndexes(knownPlayers);
  const seen = new Set<string>();
  const result: DraftLobbyPlayer[] = [];

  for (const entry of extractLobbyParticipantNames(text)) {
    const fullKey = lobbyIdentityKey(entry);
    const { name } = splitRiotId(entry);
    const nameKey = name.toLowerCase();
    const knownPlayer =
      indexes.byRiotId.get(fullKey) ?? indexes.byName.get(nameKey) ?? null;
    const finalKey = knownPlayer?.riotId
      ? lobbyIdentityKey(knownPlayer.riotId)
      : fullKey;
    if (seen.has(finalKey)) continue;

    seen.add(finalKey);
    result.push(createLobbyPlayer(entry, knownPlayer, rankPoints));
  }

  return result;
}

export function createManualLobbyPlayer(
  entry: string,
  rankPoints: Record<RankBucket, number> = defaultRankPoints,
): DraftLobbyPlayer | null {
  const normalizedEntry = normalizeRiotId(entry);
  if (!normalizedEntry) return null;
  return createLobbyPlayer(normalizedEntry, null, rankPoints);
}

function pointTotal(players: DraftLobbyPlayer[]): number {
  return players.reduce((sum, player) => {
    const points = Number.isFinite(player.draftPoints) ? player.draftPoints : 0;
    return sum + points;
  }, 0);
}

function rolePenalty(player: DraftLobbyPlayer, role: Role): number {
  const roles = lobbyPlayerRoles(player);
  if (roles.includes(role)) return 0;
  if (!roles.length) return 3;
  return 4;
}

function permutePlayers(players: DraftLobbyPlayer[]): DraftLobbyPlayer[][] {
  if (players.length <= 1) return [players];
  const result: DraftLobbyPlayer[][] = [];

  for (let index = 0; index < players.length; index += 1) {
    const current = players[index];
    const rest = [...players.slice(0, index), ...players.slice(index + 1)];
    for (const tail of permutePlayers(rest)) {
      result.push([current, ...tail]);
    }
  }

  return result;
}

function roleCombinations(size: number): Role[][] {
  const result: Role[][] = [];

  function walk(start: number, combo: Role[]) {
    if (combo.length === size) {
      result.push(combo);
      return;
    }

    for (let index = start; index < coreRoles.length; index += 1) {
      walk(index + 1, [...combo, coreRoles[index]]);
    }
  }

  walk(0, []);
  return result;
}

function bestRoleAssignment(players: DraftLobbyPlayer[]) {
  let best: {
    slots: Record<Role, DraftLobbyPlayer | null>;
    penalty: number;
    offRoleCount: number;
  } | null = null;
  const roleSets = roleCombinations(players.length);

  for (const roles of roleSets) {
    for (const permutation of permutePlayers(players)) {
      const slots = createEmptyTeam('assignment', 'assignment').slots as Record<
        Role,
        DraftLobbyPlayer | null
      >;
      let penalty = 0;
      let offRoleCount = 0;

      for (let index = 0; index < roles.length; index += 1) {
        const role = roles[index];
        const player = permutation[index];
        const currentPenalty = rolePenalty(player, role);
        penalty += currentPenalty;
        if (currentPenalty > 0) offRoleCount += 1;
        slots[role] = player;
      }

      if (
        !best ||
        penalty < best.penalty ||
        (penalty === best.penalty && offRoleCount < best.offRoleCount)
      ) {
        best = { slots, penalty, offRoleCount };
      }
    }
  }

  return best;
}

function bitCount(value: number): number {
  let count = 0;
  let current = value;
  while (current) {
    count += current & 1;
    current >>= 1;
  }
  return count;
}

function createTeamFromAssignment(
  name: string,
  id: string,
  slots: Record<Role, DraftLobbyPlayer | null>,
): Team {
  const team = createEmptyTeam(name, id);
  for (const role of coreRoles) {
    team.slots[role] = slots[role];
  }
  return team;
}

type InhouseBalanceCandidate = {
  aAssignment: NonNullable<ReturnType<typeof bestRoleAssignment>>;
  bAssignment: NonNullable<ReturnType<typeof bestRoleAssignment>>;
  totals: [number, number];
  pointGap: number;
  rolePenalty: number;
  offRoleCount: number;
  signature: string;
};

function assignmentSignature(
  slots: Record<Role, DraftLobbyPlayer | null>,
): string {
  return coreRoles.map((role) => slots[role]?.riotId ?? '').join('|');
}

function candidateSignature(
  candidate: Omit<InhouseBalanceCandidate, 'signature'>,
): string {
  return `${assignmentSignature(candidate.aAssignment.slots)}::${assignmentSignature(
    candidate.bAssignment.slots,
  )}`;
}

function normalizeVariation(value: unknown): number {
  const variation = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(variation) ? Math.max(0, Math.floor(variation)) : 0;
}

export function balanceInhouseTeams(
  players: DraftLobbyPlayer[],
  options: InhouseBalanceOptions = {},
): InhouseBalanceResult {
  const warnings: string[] = [];
  const participantCount = sanitizeInhouseParticipantCount(
    options.participantCount,
  );
  const teamSize = participantCount / 2;
  const validPlayers = players.filter((player) =>
    Number.isFinite(player.draftPoints),
  );
  const uniqueKeys = new Set(
    validPlayers.map((player) => lobbyIdentityKey(player.riotId)),
  );

  if (players.length !== participantCount) {
    return {
      ok: false,
      teams: [],
      totals: [0, 0],
      pointGap: 0,
      warnings: [
        `Auto-Balance needs exactly ${participantCount} unique lobby players.`,
      ],
    };
  }

  if (
    validPlayers.length !== participantCount ||
    uniqueKeys.size !== participantCount
  ) {
    return {
      ok: false,
      teams: [],
      totals: [0, 0],
      pointGap: 0,
      warnings: [
        'Every lobby player needs a unique Riot ID/name and a finite point value.',
      ],
    };
  }

  const candidates: InhouseBalanceCandidate[] = [];

  const totalMasks = 1 << validPlayers.length;
  for (let mask = 0; mask < totalMasks; mask += 1) {
    if ((mask & 1) === 0 || bitCount(mask) !== teamSize) continue;

    const aPlayers: DraftLobbyPlayer[] = [];
    const bPlayers: DraftLobbyPlayer[] = [];
    for (let index = 0; index < validPlayers.length; index += 1) {
      if (mask & (1 << index)) aPlayers.push(validPlayers[index]);
      else bPlayers.push(validPlayers[index]);
    }

    const aAssignment = bestRoleAssignment(aPlayers);
    const bAssignment = bestRoleAssignment(bPlayers);
    if (!aAssignment || !bAssignment) continue;

    const totals: [number, number] = [
      pointTotal(aPlayers),
      pointTotal(bPlayers),
    ];
    const pointGap = Math.abs(totals[0] - totals[1]);
    const rolePenaltyTotal = aAssignment.penalty + bAssignment.penalty;
    const offRoleCount = aAssignment.offRoleCount + bAssignment.offRoleCount;
    const candidate = {
      aAssignment,
      bAssignment,
      totals,
      pointGap,
      rolePenalty: rolePenaltyTotal,
      offRoleCount,
    };

    candidates.push({
      ...candidate,
      signature: candidateSignature(candidate),
    });
  }

  if (!candidates.length) {
    return {
      ok: false,
      teams: [],
      totals: [0, 0],
      pointGap: 0,
      warnings: [
        `No valid ${teamSize}v${teamSize} split could be generated from this lobby.`,
      ],
    };
  }

  candidates.sort(
    (a, b) =>
      a.pointGap - b.pointGap ||
      a.rolePenalty - b.rolePenalty ||
      a.offRoleCount - b.offRoleCount ||
      a.signature.localeCompare(b.signature),
  );

  const bestGap = candidates[0].pointGap;
  const tolerance =
    typeof options.pointGapTolerance === 'number' &&
    Number.isFinite(options.pointGapTolerance)
      ? Math.max(0, Math.round(options.pointGapTolerance))
      : 3;
  const variationPool = candidates.filter(
    (candidate) => candidate.pointGap <= bestGap + tolerance,
  );
  const variation = normalizeVariation(options.variation);
  const variationIndex = variationPool.length
    ? variation % variationPool.length
    : 0;
  const selected = variationPool[variationIndex] ?? candidates[0];

  if (selected.rolePenalty > 0) {
    warnings.push(
      'Some players were assigned off-role to keep the teams close on points.',
    );
  }

  return {
    ok: true,
    teams: [
      createTeamFromAssignment(
        'Blue Side',
        'inhouse-blue',
        selected.aAssignment.slots,
      ),
      createTeamFromAssignment(
        'Red Side',
        'inhouse-red',
        selected.bAssignment.slots,
      ),
    ],
    totals: selected.totals,
    pointGap: selected.pointGap,
    warnings,
    variationIndex,
    variationCount: variationPool.length,
  };
}
