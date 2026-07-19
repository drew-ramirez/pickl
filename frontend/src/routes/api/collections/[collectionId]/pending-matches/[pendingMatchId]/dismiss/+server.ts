import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { canManageMatches } from '$lib/permissions/collection-permissions';
import { dismissPendingMatch } from '$lib/server/mongo/pending-matches-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';

export const POST: RequestHandler = async ({ locals, params }) => {
  const collectionId = params.collectionId?.trim();
  const pendingMatchId = params.pendingMatchId?.trim();
  if (!collectionId || !pendingMatchId) throw error(400, 'Ids are required.');
  if (!locals.session) throw error(401, 'Authentication required.');
  const user = await getUserById(locals.session.userId);
  if (!user || !canManageMatches(user, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }
  const dismissed = await dismissPendingMatch(collectionId, pendingMatchId);
  if (!dismissed) {
    return json(
      { error: 'This pending match cannot be dismissed.' },
      { status: 409 },
    );
  }
  return json({ ok: true });
};
