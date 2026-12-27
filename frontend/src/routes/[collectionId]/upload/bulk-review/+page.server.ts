import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import {
  listBulkReviewEntries,
  serializeBulkReviewEntry,
  serializeBulkReviewSummary,
} from '$lib/server/mongo/bulk-review/repository';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import { listReviewedPlayerNames } from '$lib/server/mongo/games/reviewed-player-names';

export const load: PageServerLoad = async ({ locals, params, url }) => {
  if (!hasMongoConfiguration()) throw error(503, 'MongoDB is not configured.');
  const collectionId = params.collectionId;
  const session = locals.session;
  if (!session || !collectionId) throw redirect(303, '/auth/discord/login');
  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'Collection manager permissions are required.');
  }

  const [entries, collectionPlayers, reviewedNames] = await Promise.all([
    listBulkReviewEntries(collectionId),
    listCollectionPlayers(collectionId),
    listReviewedPlayerNames(collectionId),
  ]);
  const requestedId = url.searchParams.get('entry')?.trim();
  const selected =
    entries.find((entry) => entry._id.toString() === requestedId) ??
    entries.find((entry) => entry.status === 'pending_review') ??
    entries[0] ??
    null;

  return {
    collectionId,
    playerSuggestions: Array.from(
      new Set([
        ...reviewedNames,
        ...collectionPlayers.flatMap((player) => [
          player.riotId,
          player.gameName,
          ...(player.aliases ?? []).flatMap((alias) => [
            alias.riotId,
            alias.gameName,
          ]),
          ...(player.localAliases ?? []).map((alias) => alias.name),
        ]),
      ]),
    )
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
    entries: entries.map(serializeBulkReviewSummary),
    selected: selected ? serializeBulkReviewEntry(selected) : null,
  };
};
