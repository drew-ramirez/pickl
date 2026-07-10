import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  listGames,
  upsertGame,
  type GameScopeFilter,
  type UpsertGamePayload,
} from '$lib/server/mongo/games/repository';
import { requireAdmin } from '$lib/server/api/admin-auth';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { logAdminAction } from '$lib/server/admin-logger';
import { invalidateStatsCache, loadStats } from '$lib/server/stats-aggregator';
import { listTournaments } from '$lib/server/mongo/tournaments/repository';

function ensureMongo(): void {
  if (!hasMongoConfiguration()) {
    throw error(
      503,
      'MongoDB is not configured. Set MONGODB_URI to enable this endpoint.',
    );
  }
}

function sanitizeGamePayload(input: unknown): UpsertGamePayload | null {
  if (!input || typeof input !== 'object') return null;

  const candidate = input as Record<string, unknown>;

  if (!candidate.meta || typeof candidate.meta !== 'object') return null;
  if (!Array.isArray(candidate.teams)) return null;

  const reserved = new Set(['_id', 'createdAt', 'updatedAt', 'logSummary']);

  const sanitized: UpsertGamePayload = {
    slug: typeof candidate.slug === 'string' ? candidate.slug : undefined,
    meta: candidate.meta as UpsertGamePayload['meta'],
    teams: candidate.teams as UpsertGamePayload['teams'],
  };

  for (const [key, value] of Object.entries(candidate)) {
    if (key === 'slug' || key === 'meta' || key === 'teams') continue;
    if (reserved.has(key)) continue;
    (sanitized as Record<string, unknown>)[key] = value;
  }

  return sanitized;
}

export const GET: RequestHandler = async (event) => {
  ensureMongo();
  requireAdmin(event);

  const games = await listGames();

  const data = games.map(({ _id, ...rest }) => ({
    id: _id.toString(),
    ...rest,
  }));

  return json({ data });
};

export const POST: RequestHandler = async (event) => {
  ensureMongo();

  let body: unknown;

  try {
    body = await event.request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const clientLogSummary =
    body &&
    typeof body === 'object' &&
    typeof (body as any).logSummary === 'string'
      ? ((body as any).logSummary as string)
      : null;

  const payload = sanitizeGamePayload(body);

  if (!payload) {
    return json(
      {
        error:
          'Invalid game payload. Expected an object with at least "meta" and "teams" properties.',
      },
      { status: 400 },
    );
  }

  const session = event.locals.session;
  if (!session) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  const targetCollections = new Set<string>();
  if (
    typeof payload.collectionId === 'string' &&
    payload.collectionId.trim().length
  ) {
    targetCollections.add(payload.collectionId.trim());
  }
  if (Array.isArray(payload.collectionIds)) {
    for (const id of payload.collectionIds) {
      if (typeof id === 'string' && id.trim().length)
        targetCollections.add(id.trim());
    }
  }
  if (typeof payload.leagueId === 'string' && payload.leagueId.trim().length) {
    targetCollections.add(payload.leagueId.trim());
  }

  if (!targetCollections.size) {
    return json(
      { error: 'collectionId required to save a game' },
      { status: 400 },
    );
  }

  if (targetCollections.size > 1) {
    return json(
      { error: 'A game can only be saved to one collectionId.' },
      { status: 400 },
    );
  }

  const unauthorized = Array.from(targetCollections).filter(
    (id) => !canManageMatches(permissionUser, id),
  );

  if (unauthorized.length) {
    return json({ error: 'Forbidden' }, { status: 403 });
  }

  const targetCollectionId = Array.from(targetCollections)[0];
  payload.collectionId = targetCollectionId;
  delete payload.collectionIds;
  delete payload.leagueId;

  const result = await upsertGame(payload);

  const isCreate = Boolean(result.upsertedId);
  const hasScreenshotImport =
    Array.isArray(payload.sources) &&
    payload.sources.some(
      (src: any) =>
        src &&
        typeof src === 'object' &&
        (src.reference === 'screenshot-import' || src.type === 'upload'),
    );
  const action = isCreate ? 'create_match' : 'edit_match';
  const primaryCollectionId = payload.collectionId ?? null;
  const teamNames =
    Array.isArray(payload.teams) && payload.teams.length
      ? payload.teams
          .map((t: any) => {
            if (!t || typeof t !== 'object') return null;
            if (typeof (t as any).displayName === 'string')
              return (t as any).displayName;
            if (typeof (t as any).name === 'string') return (t as any).name;
            return null;
          })
          .filter(Boolean)
      : [];
  const dateString =
    payload.meta && typeof (payload.meta as any).date === 'string'
      ? (payload.meta as any).date
      : null;
  const changeSummary = clientLogSummary ?? null;
  const clientLogDetails =
    body && typeof body === 'object' && Array.isArray((body as any).logDetails)
      ? ((body as any).logDetails as unknown[]).filter((v) => {
          // allow structured detail objects or strings
          if (typeof v === 'string') return v.trim().length > 0;
          if (v && typeof v === 'object' && 'name' in (v as any)) return true;
          return false;
        })
      : null;
  const gameSummaryParts = changeSummary
    ? [changeSummary]
    : [
        teamNames.length ? `${teamNames.join(' vs ')}` : null,
        dateString ? `${dateString}` : null,
      ].filter(Boolean);

  void logAdminAction({
    action,
    actorId: session.userId,
    actorName: session.username ?? null,
    collectionId: primaryCollectionId,
    resourceType: 'game',
    resourceId: result.slug ?? payload.slug ?? null,
    meta: {
      upsertedId: result.upsertedId,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      collectionId: payload.collectionId,
      slug: result.slug ?? payload.slug ?? null,
      source: hasScreenshotImport ? 'screenshot-import' : 'manual',
      teams: teamNames,
      date: dateString,
      summary: gameSummaryParts.join(' · '),
      details: clientLogDetails ?? undefined,
    },
    event,
  }).catch((err) => {
    console.error('[admin-log] failed to log game upsert', err);
  });

  // Kick off stats recompute for affected collections and scopes (fire-and-forget).
  for (const collectionId of [targetCollectionId]) {
    void (async () => {
      try {
        // build scopes: all, pickup, and per-tournament
        const scopes: GameScopeFilter[] = [{}, { scope: 'pickup' }];
        const tournaments = await listTournaments(collectionId);
        for (const tournament of tournaments) {
          if (tournament.tournamentId) {
            scopes.push({
              scope: 'tournament',
              tournamentId: tournament.tournamentId,
            });
          }
        }

        for (const scope of scopes) {
          invalidateStatsCache({ collectionId, scope });
          void loadStats(collectionId, scope, { forceRecompute: true }).catch(
            (err) => {
              console.warn(
                '[stats] recompute after game upsert failed',
                { collectionId, scope },
                err,
              );
            },
          );
        }
      } catch (err) {
        console.warn(
          '[stats] failed to schedule recompute after game upsert',
          { collectionId },
          err,
        );
      }
    })();
  }

  return json(
    {
      slug: result.slug,
      upsertedId: result.upsertedId,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
    },
    { status: result.upsertedId ? 201 : 200 },
  );
};
