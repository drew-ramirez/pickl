import { getDatabase } from '../client';
import { env } from '$env/dynamic/private';
import {
  cleanPlayerName,
  isUnresolvedPlayerName,
  playerNameKey,
} from '$lib/domain/player-names';

/** Suggestions come only from explicitly reviewed rows in this collection. */
export async function listReviewedPlayerNames(
  collectionId: string,
): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db
    .collection(env.MONGODB_GAMES_COLLECTION || 'games')
    .aggregate<{ _id: string }>([
      { $match: { collectionId } },
      { $unwind: '$teams' },
      { $unwind: '$teams.players' },
      { $match: { 'teams.players.nameReviewStatus': 'reviewed' } },
      { $group: { _id: '$teams.players.summoner' } },
      { $sort: { _id: 1 } },
      { $limit: 1000 },
    ])
    .toArray();
  const names = new Map<string, string>();
  for (const row of rows) {
    if (typeof row._id !== 'string' || isUnresolvedPlayerName(row._id))
      continue;
    names.set(playerNameKey(row._id), cleanPlayerName(row._id));
  }
  return [...names.values()];
}
