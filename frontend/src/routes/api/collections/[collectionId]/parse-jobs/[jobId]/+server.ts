import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getParserJob,
  serializeParserJob,
} from '$lib/server/mongo/parser/jobs-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';

function ensureMongo(): void {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured.');
  }
}

export const GET: RequestHandler = async (event) => {
  ensureMongo();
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

  const job = await getParserJob(collectionId, jobId);
  if (!job) {
    throw error(404, 'Parser job not found.');
  }

  return json({ data: await serializeParserJob(job, { includeResult: true }) });
};
