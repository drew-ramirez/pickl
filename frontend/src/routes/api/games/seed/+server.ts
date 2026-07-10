import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/api/admin-auth';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { seedGamesFromFilesystem } from '$lib/server/mongo/seed';
import type { GameScope } from '$lib/server/mongo/games/repository';

export const POST: RequestHandler = async (event) => {
  requireAdmin(event);

  if (!hasMongoConfiguration()) {
    return json(
      { error: 'MongoDB is not configured. Set MONGODB_URI before seeding.' },
      { status: 503 },
    );
  }

  let body: unknown = null;

  try {
    body = await event.request.json();
  } catch {
    // empty body is fine
  }

  let collectionId: string | undefined;
  let scope: GameScope | undefined;
  let tournamentId: string | null | undefined;
  let tournamentStageId: string | null | undefined;

  if (body && typeof body === 'object') {
    const maybeId = (body as Record<string, unknown>).collectionId;
    if (typeof maybeId === 'string' && maybeId.trim().length) {
      collectionId = maybeId.trim();
    }

    const maybeScope = (body as Record<string, unknown>).scope;
    if (typeof maybeScope === 'string' && maybeScope.trim().length) {
      const normalized = maybeScope.trim().toLowerCase();
      if (normalized === 'pickup' || normalized === 'tournament') {
        scope = normalized;
      } else {
        return json(
          { error: 'Invalid scope. Expected "pickup" or "tournament".' },
          { status: 400 },
        );
      }
    }

    if ('tournamentId' in (body as Record<string, unknown>)) {
      const maybeTournamentId = (body as Record<string, unknown>).tournamentId;
      if (
        typeof maybeTournamentId === 'string' &&
        maybeTournamentId.trim().length
      ) {
        tournamentId = maybeTournamentId.trim();
      } else if (maybeTournamentId === null) {
        tournamentId = null;
      }
    }

    if ('tournamentStageId' in (body as Record<string, unknown>)) {
      const maybeStageId = (body as Record<string, unknown>).tournamentStageId;
      if (typeof maybeStageId === 'string' && maybeStageId.trim().length) {
        tournamentStageId = maybeStageId.trim();
      } else if (maybeStageId === null) {
        tournamentStageId = null;
      }
    }
  }

  if (!collectionId) {
    const queryId = event.url.searchParams.get('collectionId');
    if (queryId && queryId.trim().length) {
      collectionId = queryId.trim();
    }
  }

  if (!scope) {
    const queryScope = event.url.searchParams.get('scope');
    if (queryScope && queryScope.trim().length) {
      const normalized = queryScope.trim().toLowerCase();
      if (normalized === 'pickup' || normalized === 'tournament') {
        scope = normalized;
      } else {
        return json(
          { error: 'Invalid scope. Expected "pickup" or "tournament".' },
          { status: 400 },
        );
      }
    }
  }

  if (!tournamentId && event.url.searchParams.has('tournamentId')) {
    const queryTournamentId = event.url.searchParams.get('tournamentId');
    tournamentId =
      queryTournamentId && queryTournamentId.trim().length
        ? queryTournamentId.trim()
        : null;
  }

  if (!tournamentStageId && event.url.searchParams.has('tournamentStageId')) {
    const queryTournamentStageId =
      event.url.searchParams.get('tournamentStageId');
    tournamentStageId =
      queryTournamentStageId && queryTournamentStageId.trim().length
        ? queryTournamentStageId.trim()
        : null;
  }

  const summary = await seedGamesFromFilesystem({
    collectionId,
    scope,
    tournamentId,
    tournamentStageId,
  });
  const status = summary.errors.length ? 207 : 201;

  return json(summary, { status });
};
