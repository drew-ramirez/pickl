import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadStats } from '$lib/server/stats-aggregator';
import { hasMongoConfiguration } from '$lib/server/mongo/client';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import {
  canManageMatches,
  getPermissionUserForSession,
} from '$lib/server/auth/collection-authorization';
import type { CollectionPlayerDocument } from '$lib/types/collection-player';
import { buildSummonerSuggestions, type StatRosterPlayer } from './suggestions';

export const load: PageServerLoad = async ({ locals, params }) => {
  const session = locals.session;
  const collectionId = params.collectionId;

  if (!session || !collectionId) {
    throw error(401, 'Authentication required');
  }

  if (!hasMongoConfiguration()) {
    throw error(503, 'MongoDB is not configured');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (!permissionUser || !canManageMatches(permissionUser, collectionId)) {
    throw error(403, 'You do not have access to this tool');
  }

  let statPlayers: StatRosterPlayer[] = [];
  try {
    const stats = await loadStats(collectionId, undefined, {
      sections: ['players'],
    });
    if (Array.isArray(stats?.playerDetails)) {
      statPlayers = stats.playerDetails.map((player) => ({
        name: player.name,
        teams: player.teams,
        signatureChampion: player.signatureChampion,
      }));
    }
  } catch (err) {
    console.error('[screenshot-import] failed to load player roster', err);
  }

  let importedPlayers: CollectionPlayerDocument[] = [];
  try {
    importedPlayers = await listCollectionPlayers(collectionId);
  } catch (err) {
    console.error('[screenshot-import] failed to load imported players', err);
  }

  return {
    rosterPlayers: buildSummonerSuggestions({ statPlayers, importedPlayers }),
  };
};
