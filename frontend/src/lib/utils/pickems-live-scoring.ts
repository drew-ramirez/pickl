const DEFAULT_WEIGHTS = [1, 0.8, 0.6, 0.4, 0.2];

export type LeaderId = string;

export function scoreSingleAnswer(
  answerId: string | null | undefined,
  leaders: LeaderId[] | null | undefined,
  points: number,
  weights: number[] = DEFAULT_WEIGHTS,
): { score: number; rank: number | null; weight: number } {
  if (!answerId || !leaders || !leaders.length || points <= 0) {
    return { score: 0, rank: null, weight: 0 };
  }

  const normalized = leaders.map((id) => String(id));
  const target = String(answerId);
  const index = normalized.indexOf(target);

  if (index === -1 || index >= weights.length) {
    return { score: 0, rank: null, weight: 0 };
  }

  const weight = weights[index] ?? 0;
  return {
    score: points * weight,
    rank: index + 1,
    weight,
  };
}

export function getDefaultWeights(): number[] {
  return [...DEFAULT_WEIGHTS];
}

type LeaderboardEntry = {
  id?: string;
  championId?: string;
  playerId?: string;
  teamId?: string;
  label?: string;
  score?: number;
  value?: number;
  [key: string]: unknown;
};

type Leaderboards = {
  champions?: {
    mostPicked?: LeaderboardEntry[];
    mostBanned?: LeaderboardEntry[];
    highestWinrate?: LeaderboardEntry[];
    lowestWinrate?: LeaderboardEntry[];
    mostKills?: LeaderboardEntry[];
  };
  players?: {
    highestKda?: LeaderboardEntry[];
    mostUniqueChamps?: LeaderboardEntry[];
    pentakills?: LeaderboardEntry[];
    firstBloods?: LeaderboardEntry[];
    killsSingle?: LeaderboardEntry[];
    objectiveDamageSingle?: LeaderboardEntry[];
    totalDamageSingle?: LeaderboardEntry[];
    wardsDestroyed?: LeaderboardEntry[];
    assistsSingle?: LeaderboardEntry[];
    goldSingle?: LeaderboardEntry[];
  };
  teams?: {
    uniqueChamps?: LeaderboardEntry[];
    longestGame?: LeaderboardEntry[];
    shortestGame?: LeaderboardEntry[];
    mostKills?: LeaderboardEntry[];
    objectives?: LeaderboardEntry[];
    towers?: LeaderboardEntry[];
  };
  event?: {
    pentakills?: LeaderboardEntry[];
    sideWins?: LeaderboardEntry[];
    sideDragons?: LeaderboardEntry[];
    longestGame?: LeaderboardEntry[];
    towers?: LeaderboardEntry[];
  };
  [key: string]: unknown;
};

// Map question IDs or categories to a leaderboard path; extend as needed.
const CHAMPION_MAP = new Map<
  string,
  (lb: Leaderboards) => LeaderboardEntry[] | undefined
>([
  ['champion-most-picked', (lb) => lb.champions?.mostPicked],
  ['champion-most-banned', (lb) => lb.champions?.mostBanned],
  ['champion-highest-winrate', (lb) => lb.champions?.highestWinrate],
  ['champion-lowest-winrate', (lb) => lb.champions?.lowestWinrate],
  ['champion-most-kills', (lb) => lb.champions?.mostKills],
]);

const PLAYER_MAP = new Map<
  string,
  (lb: Leaderboards) => LeaderboardEntry[] | undefined
>([
  ['player-highest-kda', (lb) => lb.players?.highestKda],
  ['player-most-different-champions', (lb) => lb.players?.mostUniqueChamps],
  ['player-first-pentakill', (lb) => lb.players?.pentakills],
  ['player-most-first-bloods', (lb) => lb.players?.firstBloods],
  ['player-most-kills-single-game', (lb) => lb.players?.killsSingle],
  [
    'player-most-objective-damage-single-game',
    (lb) => lb.players?.objectiveDamageSingle,
  ],
  [
    'player-most-total-damage-single-game',
    (lb) => lb.players?.totalDamageSingle,
  ],
  [
    'player-most-wards-destroyed-single-game',
    (lb) => lb.players?.wardsDestroyed,
  ],
  ['player-most-assists-single-game', (lb) => lb.players?.assistsSingle],
  ['player-most-gold-earned-single-game', (lb) => lb.players?.goldSingle],
]);

const TEAM_MAP = new Map<
  string,
  (lb: Leaderboards) => LeaderboardEntry[] | undefined
>([
  ['team-most-unique-champions', (lb) => lb.teams?.uniqueChamps],
  ['team-longest-game', (lb) => lb.teams?.longestGame],
  ['team-shortest-game', (lb) => lb.teams?.shortestGame],
  ['team-most-kills', (lb) => lb.teams?.mostKills],
  ['team-most-objectives', (lb) => lb.teams?.objectives],
  ['team-most-towers', (lb) => lb.teams?.towers],
]);

const EVENT_MAP = new Map<
  string,
  (lb: Leaderboards) => LeaderboardEntry[] | undefined
>([
  ['event-total-pentakills', (lb) => lb.event?.pentakills],
  ['event-side-more-wins', (lb) => lb.event?.sideWins],
  ['event-side-more-dragons', (lb) => lb.event?.sideDragons],
  ['event-longest-game-time', (lb) => lb.event?.longestGame],
  ['event-total-towers', (lb) => lb.event?.towers],
]);

function resolveLeaders(
  questionId: string,
  category: string | undefined,
  status: Leaderboards,
  answerId?: string | null,
) {
  // Explicit maps first
  if (CHAMPION_MAP.has(questionId))
    return CHAMPION_MAP.get(questionId)?.(status) ?? [];
  if (PLAYER_MAP.has(questionId))
    return PLAYER_MAP.get(questionId)?.(status) ?? [];
  if (TEAM_MAP.has(questionId)) return TEAM_MAP.get(questionId)?.(status) ?? [];
  if (EVENT_MAP.has(questionId)) {
    const raw = EVENT_MAP.get(questionId)?.(status) ?? [];
    // Handle bucketed options for event questions
    if (questionId === 'event-total-pentakills') {
      const total = raw[0]?.value ?? 0;
      const bucket = bucketPentakills(total);
      return bucket ? [{ id: bucket }] : [];
    }
    if (questionId === 'event-total-towers') {
      const total = raw[0]?.value ?? 0;
      const bucket = bucketTowers(total);
      return bucket ? [{ id: bucket }] : [];
    }
    if (questionId === 'event-longest-game-time') {
      const label = raw[0]?.label ?? '';
      const mapped = labelToGameTimeOption(label);
      return mapped ? [{ id: mapped }] : [];
    }
    if (
      questionId === 'event-side-more-wins' ||
      questionId === 'event-side-more-dragons'
    ) {
      // Map labels like "Blue Side"/"Red Side" to option ids 'blue'/'red' (no tie data in leaders)
      return raw.map((entry: LeaderboardEntry) => {
        const label = (entry.label ?? '').toLowerCase();
        if (label.includes('blue')) return { id: 'blue' };
        if (label.includes('red')) return { id: 'red' };
        return { id: String(entry.label ?? '') };
      });
    }
    return raw;
  }

  // fallback by category if no specific mapping
  if (category === 'champions') {
    return status.champions?.mostPicked ?? [];
  }
  if (category === 'players') {
    return status.players?.killsSingle ?? [];
  }
  if (category === 'teams') {
    return status.teams?.mostKills ?? [];
  }
  return [];
}

function entryId(entry: LeaderboardEntry): string {
  return String(
    entry.id ??
      entry.championId ??
      entry.playerId ??
      entry.teamId ??
      entry.label ??
      '',
  );
}

export function scoreQuestionByLeaders(
  questionId: string,
  category: string | undefined,
  answerId: string | null | undefined,
  points: number,
  status: Leaderboards,
  weights: number[] = DEFAULT_WEIGHTS,
): { score: number; rank: number | null; weight: number } {
  const leaders = resolveLeaders(questionId, category, status, answerId).map(
    entryId,
  );
  return scoreSingleAnswer(answerId, leaders, points, weights);
}

function bucketPentakills(total: number): string | null {
  if (total <= 0) return '0';
  if (total === 1) return '1';
  if (total === 2) return '2';
  if (total >= 3 && total <= 4) return '3-4';
  if (total >= 5) return '5+';
  return null;
}

function bucketTowers(total: number): string | null {
  const buckets = [
    { id: '130-139', min: 130, max: 139 },
    { id: '140-149', min: 140, max: 149 },
    { id: '150-159', min: 150, max: 159 },
    { id: '160-169', min: 160, max: 169 },
    { id: '170-179', min: 170, max: 179 },
    { id: '180-189', min: 180, max: 189 },
    { id: '190-199', min: 190, max: 199 },
    { id: '200-209', min: 200, max: 209 },
    { id: '210-219', min: 210, max: 219 },
    { id: '220+', min: 220, max: Number.POSITIVE_INFINITY },
  ];

  const match = buckets.find(
    (bucket) => total >= bucket.min && total <= bucket.max,
  );
  return match?.id ?? null;
}

function labelToGameTimeOption(label: string): string | null {
  const normalized = label.toLowerCase();
  if (normalized.includes('under 30')) return 'under-30';
  if (
    normalized.includes('30:00 - 34:59') ||
    normalized.includes('30:00 – 34:59')
  )
    return '30-34';
  if (normalized.includes('35:00') && normalized.includes('39:59'))
    return '35-39';
  if (normalized.includes('40:00') && normalized.includes('44:59'))
    return '40-44';
  if (normalized.includes('over 45')) return 'over-45';
  return null;
}
