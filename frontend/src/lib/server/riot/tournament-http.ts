import { error, json } from '@sveltejs/kit';
import { isUserCollectionAdmin } from '$lib/permissions/collection-permissions';
import { getUserById } from '$lib/server/mongo/users/identity-repository';
import { TournamentInputError } from '$lib/domain/riot-tournament';
import { RiotApiError } from './tournament-client';

export async function requireTournamentAdmin(
  locals: App.Locals,
  collectionId: string,
) {
  if (!locals.session)
    throw error(401, 'Sign in to manage tournament lobbies.');
  const user = await getUserById(locals.session.userId);
  if (!user || !isUserCollectionAdmin(user, collectionId))
    throw error(403, 'Collection admin permissions are required.');
  return locals.session.userId;
}

export async function tournamentJson(request: Request): Promise<unknown> {
  if (
    request.headers.get('content-type')?.split(';')[0].trim() !==
    'application/json'
  ) {
    throw error(415, 'Content-Type must be application/json.');
  }
  // Stream a bounded body; Content-Length alone is not reliable.
  const reader = request.body?.getReader();
  if (!reader) throw error(400, 'A JSON body is required.');
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_384) {
        await reader.cancel();
        throw error(413, 'Request body is too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw error(400, 'Request body must be valid JSON.');
  }
}

export function requireTournamentOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin)
    throw error(403, 'Cross-origin requests are not allowed.');
}

export function tournamentError(cause: unknown) {
  if (cause instanceof TournamentInputError)
    return json({ error: cause.message }, { status: 400 });
  if (cause instanceof RiotApiError)
    return json(
      { error: cause.message },
      {
        status: cause.status === 429 ? 429 : 502,
        headers:
          cause.status === 429
            ? { 'Retry-After': String(Math.ceil(cause.retryAfterMs / 1000)) }
            : {},
      },
    );
  return json(
    { error: 'Tournament service is temporarily unavailable.' },
    { status: 503 },
  );
}
