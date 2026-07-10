import type { LayoutServerLoad } from './$types';
import { loadPickupSeasons, loadStats } from '$lib/server/stats-aggregator';
import type { StatsSection } from '$lib/server/stats-aggregator';
import { parseDashboardScope } from './scope-filter';
import { withPerfSpan } from '$lib/server/perf';

export const load: LayoutServerLoad = async (event) =>
  withPerfSpan('route.dashboard.layout', () => loadDashboardLayout(event), {
    collectionId: event.params.collectionId ?? 'default',
    path: event.url.pathname,
  });

async function loadDashboardLayout({
  params,
  parent,
  url,
}: Parameters<LayoutServerLoad>[0]) {
  const parentData = await parent();
  const isPickemsRoute = url.pathname.includes('/pickems');
  const isMatchesRoute = url.pathname.includes('/matches');
  const shouldLoadStats = !isPickemsRoute && !isMatchesRoute;
  const scope = parseDashboardScope(url.searchParams.get('scope'));
  const statsSections = getStatsSectionsForPath(url.pathname);
  const stats = shouldLoadStats
    ? await loadStats(params.collectionId, scope, { sections: statsSections })
    : null;
  const pickupSeasons =
    stats?.pickupSeasons && stats.pickupSeasons.length
      ? stats.pickupSeasons
      : isPickemsRoute
        ? []
        : await loadPickupSeasons(params.collectionId);
  const trimmedStats = isPickemsRoute
    ? null
    : trimStatsForPath(url.pathname, stats);

  return {
    collection: parentData.collection,
    tournaments: parentData.tournaments ?? [],
    stats: trimmedStats,
    pickupSeasons,
    scope,
    collectionId: params.collectionId ?? 'default',
  };
}

function getStatsSectionsForPath(pathname: string): readonly StatsSection[] {
  if (pathname.includes('/players')) {
    return ['players'];
  }

  if (pathname.includes('/champions')) {
    return ['champions', 'championAnalytics'];
  }

  return [
    'overview',
    'teams',
    'playerHighlights',
    'championAnalytics',
    'sourceSummary',
  ];
}

function trimStatsForPath(
  pathname: string,
  stats: Awaited<ReturnType<typeof loadStats>> | null,
) {
  if (!stats) return stats;
  const base = {
    overviewMetrics: [] as typeof stats.overviewMetrics,
    teamSummaries: [] as typeof stats.teamSummaries,
    playerHighlights: [] as typeof stats.playerHighlights,
    championAnalytics: [] as typeof stats.championAnalytics,
    championDetails: [] as typeof stats.championDetails,
    playerDetails: [] as typeof stats.playerDetails,
    matchTimeline: [] as typeof stats.matchTimeline,
    totalGames: stats.totalGames,
    lastUpdated: stats.lastUpdated,
    pickupSeasons: stats.pickupSeasons,
    sourceSummary: stats.sourceSummary,
  };

  if (pathname.includes('/players')) {
    return {
      ...base,
      playerDetails: stats.playerDetails,
    };
  }

  if (pathname.includes('/champions')) {
    return {
      ...base,
      championDetails: stats.championDetails,
      championAnalytics: stats.championAnalytics,
    };
  }

  if (pathname.includes('/matches')) {
    return base;
  }

  // Overview/default: keep the dashboard hero slices only
  return {
    ...base,
    overviewMetrics: stats.overviewMetrics,
    teamSummaries: stats.teamSummaries,
    playerHighlights: stats.playerHighlights,
    championAnalytics: stats.championAnalytics,
  };
}
