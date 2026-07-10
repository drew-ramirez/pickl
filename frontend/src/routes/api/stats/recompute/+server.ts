import { json, type RequestHandler } from '@sveltejs/kit';
import { requireAdmin } from '$lib/server/api/admin-auth';
import { invalidateStatsCache, loadStats } from '$lib/server/stats-aggregator';
import type {
  GameScope,
  GameScopeFilter,
} from '$lib/server/mongo/games/repository';

export const POST: RequestHandler = async (event) => {
  requireAdmin(event);

  let body: unknown;
  try {
    body = await event.request.json();
  } catch {
    // empty body is fine; fall back to query params
  }

  const collectionId =
    typeof (body as any)?.collectionId === 'string' &&
    (body as any).collectionId.trim().length
      ? (body as any).collectionId.trim()
      : event.url.searchParams.get('collectionId')?.trim() || undefined;
  const scopeCandidate =
    typeof (body as any)?.scope === 'string' &&
    (body as any).scope.trim().length
      ? (body as any).scope.trim()
      : event.url.searchParams.get('scope')?.trim() || undefined;
  const tournamentId =
    typeof (body as any)?.tournamentId === 'string' &&
    (body as any).tournamentId.trim().length
      ? (body as any).tournamentId.trim()
      : event.url.searchParams.get('tournamentId')?.trim() || undefined;
  const tournamentStageId =
    typeof (body as any)?.tournamentStageId === 'string' &&
    (body as any).tournamentStageId.trim().length
      ? (body as any).tournamentStageId.trim()
      : event.url.searchParams.get('tournamentStageId')?.trim() || undefined;

  const allowedScopes: GameScope[] = ['pickup', 'tournament'];
  const scopeFilter: GameScopeFilter = {
    scope:
      scopeCandidate && allowedScopes.includes(scopeCandidate as GameScope)
        ? (scopeCandidate as GameScope)
        : undefined,
    tournamentId,
    tournamentStageId,
  };

  // clear in-memory cache for this scope
  invalidateStatsCache({ collectionId, scope: scopeFilter });

  // compute and persist a fresh snapshot
  const data = await loadStats(collectionId, scopeFilter, {
    forceRecompute: true,
  });

  return json(
    {
      ok: true,
      collectionId: collectionId ?? 'default',
      scope: scopeFilter,
      computedAt: new Date().toISOString(),
      data,
    },
    { status: 201 },
  );
};
