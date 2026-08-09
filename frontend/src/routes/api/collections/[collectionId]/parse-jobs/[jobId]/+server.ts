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
import { loadCollectionPlayerIdentityResolver } from '$lib/server/collection-players/identity-resolver';
import { buildDraftIdentityEnrichment } from '$lib/server/parser-identity-enrichment';
import { addPendingIdentityOptions } from '$lib/server/parser-identity-enrichment';
import { getPendingMatch } from '$lib/server/mongo/pending-matches-repository';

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

  const data = await serializeParserJob(job, { includeResult: true });
  let identityEnrichment =
    job.status === 'succeeded'
      ? buildDraftIdentityEnrichment(
          job.result,
          await loadCollectionPlayerIdentityResolver(collectionId),
        )
      : null;
  if (identityEnrichment && job.pendingMatchId) {
    const pendingMatch = await getPendingMatch(
      collectionId,
      job.pendingMatchId,
    );
    if (pendingMatch?.parserJobId === job.jobId) {
      identityEnrichment = addPendingIdentityOptions(
        identityEnrichment,
        pendingMatch?.verifiedRiotIdentities ?? [],
      );
    }
  }
  return json({
    data: {
      ...data,
      ...(identityEnrichment ? { identityEnrichment } : {}),
    },
  });
};
