import type { StatsScopeFilter } from '$lib/server/stats-aggregator';

const DEFAULT_SCOPE = 'all';
const PICKUP_SCOPE = 'pickups';
const INHOUSE_ONLY_SCOPE = 'inhouse-only';

/**
 * Translates a scope query string from the dashboard into the structured filter
 * format expected by the stats aggregator.
 */
export function parseDashboardScope(
  value: string | null | undefined,
): StatsScopeFilter | undefined {
  if (!value || value === DEFAULT_SCOPE) {
    return undefined;
  }

  if (value === PICKUP_SCOPE || value === INHOUSE_ONLY_SCOPE) {
    return { scope: 'pickup' };
  }

  const parts = value.split(':').map((part) => part.trim());
  if (parts.length < 2) return undefined;

  const [kind, tournamentId, stageId] = parts;

  if (!tournamentId) {
    return undefined;
  }

  if (kind === 'tournament') {
    return {
      scope: 'tournament',
      tournamentId,
      tournamentStageId: stageId && stageId.length ? stageId : undefined,
    };
  }

  if (kind === 'inhouse') {
    // season-scoped inhouses: inhouse:<seasonId>
    if (parts.length === 2) {
      return {
        scope: 'pickup',
        inhouseSeason: tournamentId,
      };
    }

    // legacy inhouse stages tied to a tournament/stage
    return {
      scope: 'tournament',
      tournamentId,
      tournamentStageId: stageId && stageId.length ? stageId : undefined,
    };
  }

  return undefined;
}
