import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { cancelParserJob } from '$lib/server/mongo/parser/jobs-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

export const POST: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }

  const collectionId = event.params.collectionId ?? 'default';
  const jobId = event.params.jobId;
  const session = event.locals.session;

  if (!session) {
    throw error(401, 'Authentication required.');
  }
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }

  const canceled = await cancelParserJob(collectionId, jobId);
  if (!canceled) {
    return json(
      { error: 'Only queued jobs can be canceled.' },
      { status: 409 },
    );
  }

  return json({ ok: true });
};
