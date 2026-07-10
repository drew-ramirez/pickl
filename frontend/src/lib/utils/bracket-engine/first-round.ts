import type { Match } from '$lib/types/bracket';

export const FIRST_ROUND_LANES = new Set<Match['lane'] | undefined>([
  undefined,
  'upper',
  'swiss',
]);

/**
 * Checks whether a match belongs to the first round of its lane.
 * Lower-bracket openers are excluded because they depend on upper results.
 */
export function isFirstRoundMatch(match: Match): boolean {
  if (!match) return false;
  if (match.round !== 1) return false;
  if (match.lane === 'lower') return false;
  return FIRST_ROUND_LANES.has(match.lane);
}
