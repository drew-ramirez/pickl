import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  getBulkReviewEntry,
  readBulkReviewScoreboard,
} from '$lib/server/mongo/bulk-review/repository';

const SAFE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const GET: RequestHandler = async ({ locals, params }) => {
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  if (!locals.session) throw error(401, 'Authentication required.');
  const permissionUser = await getPermissionUserForSession(locals.session);
  if (
    !permissionUser ||
    !canManageMatches(permissionUser, params.collectionId)
  ) {
    throw error(403, 'Collection manager permissions are required.');
  }
  const entry = await getBulkReviewEntry(params.collectionId, params.entryId);
  if (!entry) throw error(404, 'Review entry not found.');
  const data = await readBulkReviewScoreboard(entry.scoreboard.fileId);
  const type = SAFE_TYPES.has(entry.scoreboard.type)
    ? entry.scoreboard.type
    : 'application/octet-stream';
  const name = entry.scoreboard.name
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 120);
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': type,
      'Content-Length': String(data.byteLength),
      'Content-Disposition': `inline; filename="${name || 'scoreboard.png'}"`,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
