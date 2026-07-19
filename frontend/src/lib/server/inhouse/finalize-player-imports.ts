import type { VerifiedRiotIdentitySnapshot } from '$lib/domain/inhouse-session';
import {
  listCollectionPlayers,
  upsertCollectionPlayer,
} from '$lib/server/mongo/collections/players-repository';

export type GameSaveWarning = {
  code: 'players_not_added';
  players: string[];
};

export function buildPlayerImportWarnings(
  unimportedRiotIds: readonly string[],
): GameSaveWarning[] {
  const players = Array.from(
    new Set(unimportedRiotIds.map((riotId) => riotId.trim()).filter(Boolean)),
  );
  return players.length ? [{ code: 'players_not_added', players }] : [];
}

export async function importVerifiedPendingPlayers(input: {
  collectionId: string;
  identities: readonly VerifiedRiotIdentitySnapshot[];
  actorId: string;
  actorName: string | null;
}): Promise<string[]> {
  const identities = new Map<string, VerifiedRiotIdentitySnapshot>();
  for (const identity of input.identities) {
    if (identity.puuid && !identities.has(identity.puuid)) {
      identities.set(identity.puuid, identity);
    }
  }
  if (!identities.size) return [];

  let existingPuuids: Set<string>;
  try {
    existingPuuids = new Set(
      (await listCollectionPlayers(input.collectionId)).map(
        (player) => player.puuid,
      ),
    );
  } catch {
    return [...identities.values()].map((identity) => identity.riotId);
  }

  const missing = [...identities.values()].filter(
    (identity) => !existingPuuids.has(identity.puuid),
  );
  const results = await Promise.allSettled(
    missing.map((identity) =>
      upsertCollectionPlayer({
        collectionId: input.collectionId,
        puuid: identity.puuid,
        riotId: identity.riotId,
        gameName: identity.gameName,
        tagLine: identity.tagLine,
        platformId: identity.platformId,
        accountRegion: identity.accountRegion,
        profileIconId: identity.profileIconId,
        peakRank: null,
        lastRank: identity.lastRank,
        importSource: {
          type: 'discord-inhouse-finalized',
          importedBy: input.actorId,
          importedByName: input.actorName,
          input: identity.riotId,
        },
      }),
    ),
  );

  return missing.flatMap((identity, index) =>
    results[index]?.status === 'rejected' ? [identity.riotId] : [],
  );
}
