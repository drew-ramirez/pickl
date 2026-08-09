import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getParserJob,
  readParserJobFile,
} from '$lib/server/mongo/parser/jobs-repository';

const SAFE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const GET: RequestHandler = async (event) => {
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  const collectionId = event.params.collectionId ?? 'default';
  const session = event.locals.session;
  if (!session) throw error(401, 'Authentication required.');
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }

  const slot = Number(event.params.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot > 3) {
    throw error(400, 'Screenshot slot must be between 0 and 3.');
  }
  const job = await getParserJob(collectionId, event.params.jobId);
  if (!job) throw error(404, 'Parser job not found.');
  const file = job.files.find((candidate) => candidate.slot === slot);
  if (!file) throw error(404, 'Parser screenshot not found.');

  const data = await readParserJobFile(file.fileId);
  const contentType = SAFE_IMAGE_TYPES.has(file.type)
    ? file.type
    : 'application/octet-stream';
  const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(data.byteLength),
      'Content-Disposition': `inline; filename="${safeName || `screenshot-${slot}.png`}"`,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
