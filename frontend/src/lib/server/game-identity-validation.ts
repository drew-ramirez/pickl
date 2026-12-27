import type { VerifiedRiotIdentitySnapshot } from '$lib/domain/inhouse-session';
import type { CollectionPlayerDocument } from '$lib/types/collection-player';
import {
  cleanPlayerName,
  isUnresolvedPlayerName,
  playerNameKey,
} from '$lib/domain/player-names';
import { createCollectionPlayerIdentityResolver } from './collection-players/identity-resolver';

export class GameIdentityValidationError extends Error {}

type CanonicalIdentity = {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: string;
};

function canonicalFromCollection(
  player: CollectionPlayerDocument,
): CanonicalIdentity {
  return {
    puuid: player.puuid,
    riotId: player.riotId,
    gameName: player.gameName,
    tagLine: player.tagLine,
    platformId: player.platformId,
  };
}

function canonicalFromPending(
  identity: VerifiedRiotIdentitySnapshot,
): CanonicalIdentity {
  return {
    puuid: identity.puuid,
    riotId: identity.riotId,
    gameName: identity.gameName,
    tagLine: identity.tagLine,
    platformId: identity.platformId,
  };
}

export function canonicalizeGamePlayerIdentities(params: {
  teams: unknown[];
  collectionPlayers: CollectionPlayerDocument[];
  pendingIdentities?: VerifiedRiotIdentitySnapshot[];
}): unknown[] {
  const canonical = new Map<string, CanonicalIdentity>();
  for (const player of params.collectionPlayers) {
    if (player.puuid)
      canonical.set(player.puuid, canonicalFromCollection(player));
  }
  for (const identity of params.pendingIdentities ?? []) {
    if (identity.puuid && !canonical.has(identity.puuid)) {
      canonical.set(identity.puuid, canonicalFromPending(identity));
    }
  }

  const assigned = new Set<string>();
  const assignedNames = new Set<string>();
  const resolver = createCollectionPlayerIdentityResolver(
    params.collectionPlayers,
  );
  return params.teams.map((team) => {
    if (!team || typeof team !== 'object' || Array.isArray(team)) return team;
    const record = team as Record<string, unknown>;
    if (!Array.isArray(record.players)) return { ...record };
    const players = record.players.map((player) => {
      if (!player || typeof player !== 'object' || Array.isArray(player)) {
        return player;
      }
      const playerRecord = player as Record<string, unknown>;
      const summoner = cleanPlayerName(
        typeof playerRecord.summoner === 'string' ? playerRecord.summoner : '',
      );
      if (
        playerRecord.identity === undefined ||
        playerRecord.identity === null
      ) {
        if (isUnresolvedPlayerName(summoner)) {
          throw new GameIdentityValidationError(
            'Confirm every player name before saving the match.',
          );
        }
        const lookup = resolver.lookup(summoner);
        if (lookup.status === 'ambiguous')
          throw new GameIdentityValidationError(
            'This player name matches multiple accounts. Select a verified Riot ID.',
          );
        if (lookup.status === 'resolved') {
          const identity = canonicalFromCollection(lookup.identity.player);
          if (assigned.has(identity.puuid))
            throw new GameIdentityValidationError(
              'The same PUUID cannot be assigned to more than one player row.',
            );
          assigned.add(identity.puuid);
          return {
            ...playerRecord,
            summoner: identity.riotId,
            identity,
            nameReviewStatus: 'reviewed',
          };
        }
        const key = playerNameKey(summoner);
        if (assignedNames.has(key))
          throw new GameIdentityValidationError(
            'The same player name cannot occupy two rows. Use full Riot IDs to distinguish players.',
          );
        assignedNames.add(key);
        return { ...playerRecord, summoner, nameReviewStatus: 'reviewed' };
      }
      if (
        typeof playerRecord.identity !== 'object' ||
        Array.isArray(playerRecord.identity)
      ) {
        throw new GameIdentityValidationError(
          'Player identity must be an object containing a PUUID.',
        );
      }
      const puuid = String(
        (playerRecord.identity as Record<string, unknown>).puuid ?? '',
      ).trim();
      const snapshot = puuid ? canonical.get(puuid) : null;
      if (!snapshot) {
        throw new GameIdentityValidationError(
          'A selected player identity is not verified for this collection or pending match.',
        );
      }
      if (assigned.has(puuid)) {
        throw new GameIdentityValidationError(
          'The same PUUID cannot be assigned to more than one player row.',
        );
      }
      assigned.add(puuid);
      return {
        ...playerRecord,
        summoner: snapshot.riotId,
        identity: snapshot,
        nameReviewStatus: 'reviewed',
      };
    });
    return { ...record, players };
  });
}
