import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasCollectionAccess } from '$lib/permissions/collection-permissions';
import { safeSameOriginPath } from '$lib/server/auth/redirect';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getInhouseDraftSession,
  touchInhouseDraftSession,
} from '$lib/server/mongo/draft/inhouse-sessions-repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';

export const GET: RequestHandler = async ({ locals, params, url }) => {
  const publicId = params.publicId?.trim();
  if (!publicId) throw error(404, 'Draft not found.');
  if (!locals.session) {
    const redirectTo = safeSameOriginPath(`${url.pathname}${url.search}`);
    throw redirect(
      303,
      `/auth/discord?redirectTo=${encodeURIComponent(redirectTo)}`,
    );
  }
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  const session = await getInhouseDraftSession(publicId);
  if (!session || session.state !== 'active') {
    throw error(404, 'This draft link expired or does not exist.');
  }
  const user = await getUserById(locals.session.userId);
  if (!user || !hasCollectionAccess(user, session.collectionId)) {
    throw error(403, 'You do not have access to this collection.');
  }
  if (!(await touchInhouseDraftSession(publicId))) {
    throw error(404, 'This draft link expired or does not exist.');
  }
  throw redirect(
    303,
    `/${encodeURIComponent(session.collectionId)}/draft?mode=inhouse&session=${encodeURIComponent(session.publicId)}`,
  );
};
