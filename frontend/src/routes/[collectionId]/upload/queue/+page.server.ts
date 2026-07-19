import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  listParserJobs,
  serializeParserJob,
} from '$lib/server/mongo/parser/jobs-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import {
  listActivePendingMatches,
  serializePendingMatch,
} from '$lib/server/mongo/pending-matches-repository';

export const load: PageServerLoad = async ({ locals, params }) => {
  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const session = locals.session;
  const collectionId = params.collectionId;
  if (!session || !collectionId) {
    throw redirect(303, '/auth/discord/login');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Forbidden');
  }

  const [jobs, pendingMatches] = await Promise.all([
    listParserJobs(collectionId, 25),
    listActivePendingMatches(collectionId),
  ]);
  return {
    collectionId,
    jobs: await Promise.all(jobs.map((job) => serializeParserJob(job))),
    pendingMatches: pendingMatches.map(serializePendingMatch),
  };
};
