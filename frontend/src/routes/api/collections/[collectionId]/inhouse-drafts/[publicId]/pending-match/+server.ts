import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  validatePendingMatchTeams,
  verifiedRiotIdentitiesForTeams,
} from '$lib/domain/pending-match';
import { canManageMatches } from '$lib/permissions/collection-permissions';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import { getInhouseDraftSession } from '$lib/server/mongo/draft/inhouse-sessions-repository';
import {
  createPendingMatch,
  serializePendingMatch,
} from '$lib/server/mongo/pending-matches-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';

export const POST: RequestHandler = async ({ locals, params, request }) => {
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  const collectionId = params.collectionId?.trim();
  const publicId = params.publicId?.trim();
  if (!collectionId || !publicId) {
    return json(
      { error: 'Collection and draft ids are required.' },
      { status: 400 },
    );
  }
  if (!locals.session) throw error(401, 'Authentication required.');
  const user = await getUserById(locals.session.userId);
  if (!user || !canManageMatches(user, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
  const session = await getInhouseDraftSession(publicId);
  if (
    !session ||
    session.state !== 'active' ||
    session.collectionId !== collectionId
  ) {
    throw error(404, 'Active in-house draft not found.');
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, { status: 400 });
  }
  const teams =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).teams
      : null;
  const validation = validatePendingMatchTeams(teams, session.seed);
  if (!validation.ok) {
    return json({ error: validation.error }, { status: 400 });
  }

  const verifiedRiotIdentities = verifiedRiotIdentitiesForTeams(
    validation.teams,
    session.seed,
  );
  const verifiedPuuids = new Set(
    verifiedRiotIdentities.map((identity) => identity.puuid),
  );
  const currentPlayers = new Map(
    (await listCollectionPlayers(collectionId)).map((player) => [
      player.puuid,
      player,
    ]),
  );
  for (const player of validation.teams.flatMap((team) => team.players)) {
    if (
      player.puuid &&
      !currentPlayers.has(player.puuid) &&
      !verifiedPuuids.has(player.puuid)
    ) {
      return json(
        {
          error: `${player.displayName} is no longer linked in this collection.`,
        },
        { status: 409 },
      );
    }
  }

  const result = await createPendingMatch({
    draftPublicId: publicId,
    collectionId,
    guildId: session.guildId,
    createdBy: locals.session.userId,
    teams: validation.teams,
    verifiedRiotIdentities,
  });
  return json(
    { data: serializePendingMatch(result.pendingMatch) },
    { status: result.created ? 201 : 200 },
  );
};
